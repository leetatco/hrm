'use strict';
module.exports = {
	/**
	 * 根据考勤日期抓取审核单，计算工衣费用并写入
	 * @url admin/hrm/salary/sys/clothes/importCost 前端调用的url参数地址
	 */
	main: async (event) => {
		let {
			data = {}, userInfo, util, filterResponse, originalParam
		} = event;
		let {
			customUtil,
			uniID,
			config,
			pubFun,
			vk,
			db,
			_,
			$
		} = util;
		let {
			attendance_ym,
			uid
		} = data;

		let res = {
			code: 0,
			msg: ''
		};
		// 业务逻辑开始-----------------------------------------------------------

		if (!attendance_ym) {
			return { code: -1, msg: "考勤日期不能为空" };
		}

		// 1. 计算当月起止时间戳
		let year = parseInt(attendance_ym.split('-')[0]);
		let month = parseInt(attendance_ym.split('-')[1]) - 1;
		let startTime = new Date(year, month, 1).getTime();
		let endTime = new Date(year, month + 1, 1).getTime() - 1;

		// 2. 抓取当月已通过的审核单		
		let applyRes = await vk.baseDao.selects({
			dbName: "bpmn-application-form",
			whereJson: {
				status: "approved",
				form_type_code: 'WORK_CLOTHES_APPLICATION',
				_add_time: _.gte(startTime).and(_.lte(endTime))
			},
			limit: 1000
		});

		let applyList = applyRes.rows || [];
		if (applyList.length === 0) {
			return { code: -1, msg: "该月份没有已通过的工衣申请单" };
		}

		// 3. 抓取所有的「工衣费用设置」得到 uniform_id -> price 的映射		
		let settingRes = await vk.baseDao.selects({
			dbName: "hrm-salary-clothes-set",
			limit: 1000
		});
		let priceMap = {};
		settingRes.rows.forEach(item => {
			priceMap[item.uniform_id] = item.price || 0;
		});

		// 【新增】4. 收集所有涉及到的员工工号，批量查库获取身份证号 (兜底)
		let employeeIds = [];
		applyList.forEach(apply => {
			// 如果是以旧换新，直接跳过收集
			if (apply.form_data?.apply_type === 'exchange') return;
			
			let items = apply.form_data?.items || [];
			items.forEach(it => {
				if (it.employee_id) {
					employeeIds.push(it.employee_id);
				}
			});
		});
		// 去重
		employeeIds = [...new Set(employeeIds)];
		
		// 调用你提供的函数获取映射
		let empInfoMap = {};
		if (employeeIds.length > 0) {
			empInfoMap = await loadEmployeeInfoMap(util, employeeIds);
		}

		// 5. 遍历审核单，按身份证(card)汇总每个人的费用
		let costMap = {}; // card -> { card, clothes_cost, comment }	

		applyList.forEach(apply => {
			let items = apply.form_data?.items || [];
			if (items.length === 0) return;

			// 判断申请类型
			let applyType = apply.form_data?.apply_type || 'receive';
			
			// 【关键过滤】如果是“以旧换新”，直接跳过不处理
			if (applyType === 'exchange') {
				return;
			}

			// 退回系数为-1，领取系数为1
			let multiplier = applyType === 'return' ? -1 : 1;
			let typeStr = applyType === 'return' ? '退回' : '领取';

			// 遍历该单据里的每一条明细
			items.forEach(it => {
				// 【修改】优先取明细里的 card，如果没有，则通过 employee_id 去 map 里查
				let card = it.card || (empInfoMap[it.employee_id] ? empInfoMap[it.employee_id].card : null);
				
				if (!card) {
					console.log(`明细缺少身份证号且未查到，跳过：`, it);
					return; // 找不到身份证则跳过这一条明细
				}

				let price = priceMap[it.uniform_id] || 0;
				let itemCost = price * Number(it.quantity || 0) * multiplier;

				if (!costMap[card]) {
					costMap[card] = {
						card: card,
						clothes_cost: 0,
						comment: ""
					};
				}
				
				costMap[card].clothes_cost += itemCost;
				
				// 备注说明
				let empName = it.employee_name || '员工';
				let remarkStr = `${it.uniform_name || ''}-${it.uniform_size || ''}码×${it.quantity}件${it.remark ? '('+it.remark+')' : ''}`;
				costMap[card].comment += `[${typeStr}]${apply.clothes_title || '工衣'}-${empName}(${remarkStr}); `;
			});
		});

		// 6. 组装最终要入库的数据
		let finalList = Object.values(costMap);
		let addCount = 0;
		let updateCount = 0;

		// 7. 写入 hrm-salary-clothes 表（有则更新，无则新增）		
		for (let row of finalList) {
			let existRes = await vk.baseDao.findByWhereJson({
				dbName: "hrm-salary-clothes",
				whereJson: {
					attendance_ym: attendance_ym,
					card: row.card
				}
			});

			if (existRes) {
				await vk.baseDao.updateById({
					dbName: "hrm-salary-clothes",
					id: existRes._id,
					dataJson: {
						clothes_cost: row.clothes_cost,
						comment: row.comment,
						update_id: uid,
						update_date: Date.now()
					}
				});
				updateCount++;
			} else {
				await vk.baseDao.add({
					dbName: "hrm-salary-clothes",
					dataJson: {
						attendance_ym: attendance_ym,
						card: row.card,
						clothes_cost: row.clothes_cost,
						comment: row.comment,
						update_id: uid,
						update_date: Date.now()
					}
				});
				addCount++;
			}
		}

		res.msg = "处理成功";
		res.total = finalList.length;
		res.addCount = addCount;
		res.updateCount = updateCount;

		// 业务逻辑结束-----------------------------------------------------------
		return res;
	},
};

// 加载员工基础信息（如卡号、公司ID、部门ID，为特殊逻辑准备）
async function loadEmployeeInfoMap(util, employees) {
	const {
		vk,
		_
	} = util;
	const map = {};
	const empRes = await vk.baseDao.select({
		dbName: 'hrm-employees',
		whereJson: {
			employee_id: _.in(employees)
		},
		fieldJson: {
			employee_id: true,
			card: true
		},
		pageSize: -1
	});
	for (const e of empRes.rows) map[e.employee_id] = e;
	return map;
}