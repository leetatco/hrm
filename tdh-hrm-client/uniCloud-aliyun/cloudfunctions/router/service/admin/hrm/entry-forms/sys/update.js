module.exports = {
	/**
	 * 修改数据
	 * @url admin/hrm/entry-forms/sys/update 前端调用的url参数地址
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
			employee_name,
			bank_card,
			bank_id,
			location_id,
			nation_id,
			mobile,
			educational_id,
			stay,
			insurance_id,
			card,
			company_id,
			openid,
			gender,
			birth_date,
			birth_month,
			age,
			expiration_date,
			card_location,
			current_address,
			emergency_contact,
			emergency_mobile,
			marital_status,
			no_crime,
			comment,
			avatar,
			id_card_front,
			id_card_back,
			expected_salary,
			internal_name,
			interviewer_name,
			salary_name,
			probation_period,
			file_attachments
		} = data;
		let dbName = 'hrm-entry-forms'; // 表名
		// 参数验证开始
		if (vk.pubfn.isNull(_id)) return {
			code: -1,
			msg: 'id不能为空'
		};

		let checkRes = await vk.baseDao.findByWhereJson({
			dbName,
			whereJson: _.or([{
					card: card,
				},
				{
					mobile: mobile,
				},
			])
		});
		if (checkRes) {
			if (_id !== checkRes._id)
				return {
					code: -1,
					msg: "身份证号码或手机号码重复！",
					rows: checkRes
				}
		}
		// 参数验证结束		

		console.log("data:", data)

		// 执行 数据库 updateById 命令
		await vk.baseDao.updateById({
			dbName,
			id: _id,
			dataJson: {
				employee_name,
				bank_card,
				bank_id,
				location_id,
				nation_id,
				mobile,
				educational_id,
				stay,
				insurance_id,
				card,
				company_id,
				openid,
				gender,
				birth_date,
				birth_month,
				age,
				expiration_date,
				card_location,
				current_address,
				emergency_contact,
				emergency_mobile,
				marital_status,
				no_crime,
				comment,
				avatar,
				id_card_front,
				id_card_back,
				expected_salary,
				internal_name,
				interviewer_name,
				salary_name,
				probation_period,
				file_attachments,
				update_id: uid,
				update_date: new Date().getTime()
			},
		});
		// 业务逻辑结束-----------------------------------------------------------
		return res;
	},
};