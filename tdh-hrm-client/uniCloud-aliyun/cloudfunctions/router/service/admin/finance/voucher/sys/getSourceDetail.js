module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let { voucher_id } = data;
		if (vk.pubfn.isNull(voucher_id)) return { code: -1, msg: 'voucher_id不能为空' };

		let detailRes = await db.collection("fin-cash-voucher-detail")
			.where({ voucher_id })
			.orderBy("create_date", "asc")
			.get();
		let details = detailRes.data || [];

		// 补充主表信息（应收/应付单号、年月、款项等）
		for (let d of details) {
			if (d.source_type === "ar") {
				let main = await vk.baseDao.findById({ dbName: "fin-receivable", id: d.source_id });
				d.main = main || null;
			} else if (d.source_type === "ap") {
				let main = await vk.baseDao.findById({ dbName: "fin-payable", id: d.source_id });
				d.main = main || null;
			}
		}

		return { code: 0, msg: 'ok', details };
	}
}