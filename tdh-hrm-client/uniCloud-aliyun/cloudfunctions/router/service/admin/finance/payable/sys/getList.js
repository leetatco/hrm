module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let dbName = "fin-payable";
		return await vk.baseDao.getTableData({
			dbName,
			data,
			sortArr: [
				{ name: "year", type: "desc" },
				{ name: "month", type: "desc" },
				{ name: "create_date", type: "desc" }
			],
			// 副表
			foreignDB: [
				{
					dbName: "fin-dictionary",
					localKey: "supplier_id",
					foreignKey: "_id",
					as: "suppliers",
					limit: 1
				},
				{
					dbName: "fin-dictionary",
					localKey: "invoice_type_id",
					foreignKey: "_id",
					as: "invoicetypes",
					limit: 1
				},
				{
					dbName: "fin-dictionary",
					localKey: "payment_way_id",
					foreignKey: "_id",
					as: "paymentways",
					limit: 1
				},
				{
					dbName: "uni-id-users",
					localKey: "update_id",
					foreignKey: "_id",
					as: "users",
					limit: 1
				}
			]
		});
	}
}