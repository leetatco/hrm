module.exports = {
	/**
	 * 修改数据
	 * @url admin/hrm/sys/update 前端调用的url参数地址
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
			employee_id,
			card,
			company_id,
			attendance_ym,
			period_start,
			period_end,
			should_days,
			actual_days,
			should_minutes,
			actual_minutes,
			pay_days,
			pay_hours,
			salary_type,
			salary,
			rest_days,
			late_count,
			late_minutes,
			early_count,
			early_minutes,
			no_punch_count,
			absent_count,
			absent_minutes,
			overtime_minutes,
			overtime_compensatory_minutes,
			overtime_paid_minutes,
			leave_minutes,
			trip_minutes,
			outing_minutes,
			compensatory_minutes,
			exempted,
			exemption_reason,
			remedy_count,
			full_attendance,
			contract_days,
			diff_days,
			sign_status,
			signature_url,
			sign_date,
			update_date,
			update_id
		} = data;
		// 参数验证开始
		if (vk.pubfn.isNull(_id)) return {
			code: -1,
			msg: 'id不能为空'
		};

		// 参数验证结束
		let dbName = 'hrm-attendance-monthly'; // 表名
		// 执行 数据库 updateById 命令
		await vk.baseDao.updateById({
			dbName,
			id: _id,
			dataJson: {
				employee_id,
				card,
				company_id,
				attendance_ym,
				period_start,
				period_end,
				should_days,
				actual_days,
				should_minutes,
				actual_minutes,
				pay_days,
				pay_hours,
				salary_type,
				salary,
				rest_days,
				late_count,
				late_minutes,
				early_count,
				early_minutes,
				no_punch_count,
				absent_count,
				absent_minutes,
				overtime_minutes,
				overtime_compensatory_minutes,
				overtime_paid_minutes,
				leave_minutes,
				trip_minutes,
				outing_minutes,
				compensatory_minutes,
				exempted,
				exemption_reason,
				remedy_count,
				full_attendance,
				contract_days,
				diff_days,
				sign_status,
				signature_url,
				sign_date,
				update_id: uid,
				update_date: Date.now()
			},
		});
		// 业务逻辑结束-----------------------------------------------------------
		return res;
	},
};