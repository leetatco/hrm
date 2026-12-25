module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let dbName = "fin-bank-account";
		return await vk.baseDao.getTableData({
			dbName,
			data,
			sortArr: [
				{ name: "account_type", type: "asc" },
				{ name: "create_date", type: "desc" }
			],
			// 副表
			foreignDB: [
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