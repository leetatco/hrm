module.exports = {
	/**
	 * 修改数据
	 * @url admin/hrm/attendance/sys/group/update 前端调用的url参数地址
	 * data 请求参数 说明
	 * res 返回参数说明
	 * @params {Number} code 错误码，0表示成功
	 * @params {String} msg 详细信息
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
		// 业务逻辑开始-----------------------------------------------------------
		// 获取前端传过来的参数
		let {
			_id,
			group_name,
			shift_id,
			overtime_rule_id,
			punch_rule_id,
			punch_location_id = '',
			calendar_code,
			employee_ids,
			company_id,
			department_ids,
			standard_work_minutes,
			status,
			remark,
			update_date,
			updat_id
		} = data;

		let dbName = 'hrm-attendance-group'; // 表名
		// 参数验证开始
		if (vk.pubfn.isNull(_id)) return {
			code: -1,
			msg: 'id不能为空'
		};
		const existRes = await vk.baseDao.findById({
			dbName,
			id: _id
		});
		if (!existRes) return {
			code: -1,
			msg: '记录不存在'
		};

		const newVersion = (existRes.version || 1) + 1;
		// 参数验证结束

		// 执行 数据库 updateById 命令
		await vk.baseDao.updateById({
			dbName,
			id: _id,
			dataJson: {
				group_name,
				shift_id,
				overtime_rule_id,
				punch_rule_id,
				punch_location_id,
				calendar_code,
				employee_ids,
				company_id,
				department_ids,
				standard_work_minutes,
				status,
				remark,
				version: newVersion,
				update_id: uid,
				update_date: new Date().getTime()
			},
		});
		// 业务逻辑结束-----------------------------------------------------------
		return res;
	},
};