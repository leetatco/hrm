module.exports = {
	/**
	 * 查询多条记录 分页
	 * @url admin/hrm/employees/sys/getList 前端调用的url参数地址
	 * data 请求参数 说明
	 * @params {Number}         pageIndex 当前页码
	 * @params {Number}         pageSize  每页显示数量
	 * @params {Array<Object>}  sortRule  排序规则
	 * @params {object}         formData  查询条件数据源
	 * @params {Array<Object>}  columns   查询条件规则
	 * res 返回参数说明
	 * @params {Number}         code      错误码，0表示成功
	 * @params {String}         msg       详细信息
	 * @params {String}         filterWhereJson       过滤公司别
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
			keyword,
			company_ids = [],
			otherWhereJson,
			filterWhereJson
		} = data;
		let res = {
			code: 0,
			msg: ''
		};

		// 是否需要过滤公司别
		// filterWhereJson、company_ids是在云函数拦截器加载，otherWhereJson是在前端应用加载 
		const whereJson = {
			...(filterWhereJson || {}),
			...(otherWhereJson || {}),
			personHKNo: _.exists(true)
		};

		//lastWherJson加条件，在此处理
		let lastWhereJson = {};
		if (keyword) {
			lastWhereJson = _.or([{
					"departments.department_name": new RegExp(keyword)
				},
				{
					"positions.position_name": new RegExp(keyword)
				},
				{
					employee_name: new RegExp(keyword)
				}
			])
		}

		let dbName = "hrm-employees"; // 表名
		// 业务逻辑开始-----------------------------------------------------------			
		res = await vk.baseDao.getTableData({
			dbName,
			data,
			whereJson,
			sortArr: [{
				name: "center_id",
				type: "asc"
			}, {
				name: "company_id",
				type: "asc"
			}, {
				name: "department_id",
				type: "asc"
			}, {
				name: "employee_id",
				type: "asc"
			}],
			// 副表
			foreignDB: [{
					dbName: "hrm-companys",
					localKey: "company_id",
					foreignKey: "company_id",
					as: "companys",
					limit: 1
				},
				{
					dbName: "hrm-departments",
					localKey: "department_id",
					foreignKey: "department_id",
					as: "departments",
					limit: 1
				}
			],
			lastWhereJson
		});
		return res;
	}

}