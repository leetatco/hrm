module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let { uid } = data;
		let { _id, summary } = data;
		if (vk.pubfn.isNull(_id)) return { code: -1, msg: '_id不能为空' };

		let voucher = await vk.baseDao.findById({ dbName: "fin-cash-voucher", id: _id });
		if (!voucher) return { code: -1, msg: '凭证不存在' };

		await vk.baseDao.updateById({
			dbName: "fin-cash-voucher",
			id: _id,
			dataJson: {
				summary: summary || "",
				status: 2,
				update_id: uid,
				update_date: new Date().getTime()
			}
		});
		return { code: 0, msg: 'ok' };
	}
}