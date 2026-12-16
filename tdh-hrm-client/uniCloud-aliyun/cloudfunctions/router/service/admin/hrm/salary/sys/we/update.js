module.exports = {
	/**
	 * 修改数据
	 * @url admin/hrm/salary/sys/we/update 前端调用的url参数地址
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
			_
		} = util;
		let {
			uid
		} = data;
		let res = {
			code: 0,
			msg: 'ok'
		};
		let dbName = "hrm-salary-we";
		// 业务逻辑开始-----------------------------------------------------------
		let {
			_id,
			attendance_ym,
			cards,
			empids,
			employees,
			dorm_id,
			last_month_water,
			current_month_water,
			unit_price_water,
			water_cost,
			last_month_electricity,
			current_month_electricity,
			unit_price_electricity,
			electricity_cost,
			total_cost,
			total_stay_days,
			share_cost,
			comment
		} = data;

		if (vk.pubfn.isNull(_id)) return {
			code: -1,
			msg: 'id不能为空'
		};

		// 房号重复校验：同一考勤月、同一房号只能一条
		let checkRes = await vk.baseDao.findByWhereJson({
			dbName,
			whereJson: _.and([{
				attendance_ym
			}, {
				dorm_id
			}])
		});
		if (checkRes && _id !== checkRes._id) {
			return {
				code: -1,
				msg: "房号重复",
				rows: checkRes
			};
		}

		// cards / empids 由 employees 派生（无 employees 时保留前端传入值）
		const employeeList = Array.isArray(employees) ? employees : [];
		const finalCards = employeeList.length ? employeeList.map(e => e.card).filter(Boolean) : (cards || []);
		const finalEmpids = employeeList.length ? employeeList.map(e => e.employee_id).filter(Boolean) : (empids || []);

		await vk.baseDao.updateById({
			dbName,
			id: _id,
			dataJson: {
				attendance_ym,
				cards: finalCards,
				empids: finalEmpids,
				employees: employeeList,
				dorm_id,
				last_month_water,
				current_month_water,
				unit_price_water,
				water_cost,
				last_month_electricity,
				current_month_electricity,
				unit_price_electricity,
				electricity_cost,
				total_cost,
				total_stay_days,
				share_cost,
				comment,
				update_id: uid,
				update_date: new Date().getTime()
			}
		});
		// 业务逻辑结束-----------------------------------------------------------
		return res;
	}
};