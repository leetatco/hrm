module.exports = {
	/**
	 * 添加单条数据
	 * @url admin/hrm/entry-forms/sys/add 前端调用的url参数地址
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
			id_card_front,
			id_card_back,
			expected_salary,
			internal_name,
			interviewer_name,
			salary_name,
			probation_period,
			openid,
			birth_date,
			birth_month,
			age,
			gender,
			expiration_date,
			card_location,
			current_address,
			emergency_contact,
			emergency_mobile,
			marital_status,
			no_crime,
			comment,
			avatar,
			file_attachments,
		} = data;
		let dbName = 'hrm-entry-forms'; // 表名
		// 参数验证开始
		let checkRes = await vk.baseDao.findByWhereJson({
			dbName,			
			whereJson: _.or([
			  {
			    card: card,
			  },
			  {
			    mobile: mobile,
			  },
			])
		})
		if (checkRes) {
			return {
				code: -1,
				msg: "身份证号码或手机号码重复！"
			}
		}
		// 参数验证结束		
		// 执行 数据库add 命令
		res.id = await vk.baseDao.add({
			dbName,
			dataJson: {
				employee_name,
				bank_card,
				bank_id,
				location_id,
				nation_id,
				mobile,
				educational_id,
				insurance_id,
				stay,
				card,
				company_id,
				id_card_front,
				id_card_back,
				expected_salary,
				internal_name,
				interviewer_name,
				salary_name,
				probation_period,
				openid,
				birth_date,
				birth_month,
				age,
				gender,
				expiration_date,
				card_location,
				current_address,
				emergency_contact,
				emergency_mobile,
				marital_status,
				no_crime,
				comment,
				avatar,
				file_attachments,
				update_id: uid,
				update_date: new Date().getTime()
			},
		});
		// 业务逻辑结束-----------------------------------------------------------
		return res;
	},
};