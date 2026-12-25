module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let { _id } = data;
		if (vk.pubfn.isNull(_id)) return { code: -1, msg: '_id不能为空' };

		let voucher = await vk.baseDao.findById({ dbName: "fin-cash-voucher", id: _id });
		if (!voucher) return { code: -1, msg: '凭证不存在' };

		let detailRes = await db.collection("fin-cash-voucher-detail")
			.where({ voucher_id: _id })
			.orderBy("create_date", "asc")
			.get();
		let details = detailRes.data || [];

		return {
			code: 0,
			msg: 'ok',
			data: {
				voucher,
				details
			}
		};
	}
}