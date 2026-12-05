module.exports = {
	/**
	 * 查询多条记录（层级结构：公司 → 班次）
	 * @url admin/hrm/attendance/sys/shift/getList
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
			uid,
			formData = {},
			flatten = false,
			company_ids = [],
			otherWhereJson,
			filterWhereJson
		} = data;
		let res = {
			code: 0,
			msg: ''
		};

		let dbName = 'hrm-attendance-shift'; // 班次表名
		
		// 是否需要过滤公司别
		// filterWhereJson、company_ids是在云函数拦截器加载，otherWhereJson是在前端应用加载 		
		const whereJson = {
			...(formData.company_id && { company_id: formData.company_id }),
			...(formData.shift_name && { shift_name: new RegExp(formData.shift_name) }),
			...(formData.shift_type != null && formData.shift_type !== "" && { shift_type: formData.shift_type }),
			...(formData.status != null && formData.status !== "" && { status: formData.status }),
			...(filterWhereJson || {}),
			...(otherWhereJson || {})
		};	
		

		// 1. 查询所有班次（带公司、更新人副表）
		let listRes = await vk.baseDao.selects({
			dbName,
			pageIndex: 1,
			pageSize: -1,
			whereJson,
			sortArr: [{ name: "update_date", type: "desc" }],
			foreignDB: [{
					dbName: "hrm-companys",
					localKey: "company_id",
					foreignKey: "company_id",
					as: "companys",
					limit: 1
				},
				{
					dbName: "uni-id-users",
					localKey: "update_id",
					foreignKey: "_id",
					as: "users",
					limit: 1
				}
			]
		});

		let list = listRes.rows || [];

		// ============ 扁平模式（供 remote-select 使用） ============
		if (flatten) {
			const rows = list.map(item => {
				const companyName = item.companys && item.companys.company_name ? item.companys.company_name : '';
				return {
					...item,
					_id: item._id,
					shift_name: item.shift_name,
					label: `${item.shift_name}（${companyName}）` // 去掉了部门名称拼接
				};
			});
			return {
				code: 0,
				msg: '查询成功',
				rows: rows
			};
		}
		// ================================================================

		// 2. 按 company_id 分组（公司 → 班次，无部门层级）
		let companyMap = new Map();

		for (let item of list) {
			let cid = item.company_id || "unknown_company";
			let companyName = item.companys && item.companys.company_name ? item.companys.company_name : "未知公司";
			let companyNo = item.companys && (item.companys.company_no || item.companys.company_code || item.companys
				.short_name) || "";

			if (!companyMap.has(cid)) {
				companyMap.set(cid, {
					_id: `company_${cid}`,
					type: "company",
					company_id: cid,
					company_name: companyName,
					company_no: companyNo,
					companys: {
						company_name: companyName,
						company_no: companyNo
					},
					children: []
				});
			}
			let companyNode = companyMap.get(cid);

			// 直接把班次塞进公司的 children 里
			companyNode.children.push({
				...item,
				_id: item._id,
				type: "shift",
				company_id: cid,
				company_name: companyName,
				company_no: companyNo,
				companys: {
					company_name: companyName,
					company_no: companyNo
				}
			});
		}

		let treeData = [];
		companyMap.forEach(node => {
			treeData.push(node);
		});

		return {
			code: 0,
			msg: '查询成功',
			rows: treeData
		};
	}
};