module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let dbName = "fin-dictionary";

		// remote-select 的 actionData.type 会传到 data 顶层，这里转成固定查询条件
		let whereJson = {};
		if (data.type) {
			whereJson.type = data.type;
		}

		return await vk.baseDao.getTableData({
			dbName,
			data,
			whereJson,
			sortArr: [
				{ name: "type", type: "asc" },
				{ name: "sort", type: "asc" },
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