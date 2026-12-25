module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let { uid } = data;
		let res = { code: 0, msg: 'ok' };
		let dbName = "fin-bank-account";

		let { _id, account_name, account_no, bank_name, account_type, status, remark } = data;
		if (vk.pubfn.isNull(_id)) return { code: -1, msg: '_id不能为空' };

		if (account_no) {
			let checkRes = await vk.baseDao.findByWhereJson({
				dbName,
				whereJson: { account_no }
			});
			if (checkRes && checkRes._id !== _id) return { code: -1, msg: '账号已存在' };
		}

		await vk.baseDao.updateById({
			dbName,
			id: _id,
			dataJson: {
				account_name, account_no, bank_name, account_type, status, remark,
				update_id: uid,
				update_date: new Date().getTime()
			}
		});
		return res;
	}
}