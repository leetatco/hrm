module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let dbName = "fin-payable-payment";
		let payable_id = data.payable_id;
		if (vk.pubfn.isNull(payable_id)) return { code: -1, msg: 'payable_id不能为空' };

		return await vk.baseDao.getTableData({
			dbName,
			data,
			whereJson: { payable_id },
			sortArr: [
				{ name: "payment_date", type: "desc" },
				{ name: "create_date", type: "desc" }
			],
			// 副表
			foreignDB: [				
				{
					dbName: "fin-dictionary",
					localKey: "payment_way_id",
					foreignKey: "_id",
					as: "paymentways",
					limit: 1
				},
				{
					dbName: "uni-id-users",
					localKey: "create_id",
					foreignKey: "_id",
					as: "users",
					limit: 1
				}
			]
		});
	}
}