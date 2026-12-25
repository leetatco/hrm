module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let { uid } = data;
		let res = { code: 0, msg: 'ok' };
		let dbName = "fin-bank-account";

		let { account_name, account_no, bank_name, account_type = 1, status = 1, remark } = data;
		if (vk.pubfn.isNull(account_name) || vk.pubfn.isNull(account_no)) {
			return { code: -1, msg: '账户名称、账号不能为空' };
		}

		let checkRes = await vk.baseDao.findByWhereJson({
			dbName,
			whereJson: { account_no }
		});
		if (checkRes) return { code: -1, msg: '账号已存在' };

		res.id = await vk.baseDao.add({
			dbName,
			dataJson: {
				account_name, account_no, bank_name, account_type, status, remark,
				update_id: uid,
				update_date: new Date().getTime()
			}
		});
		return res;
	}
}