module.exports = {
	main: async (event) => {
		let {
			data = {}, userInfo, util
		} = event;
		let {
			vk,
			db,
			_
		} = util;
		let dbName = "fin-cash-voucher";
		return await vk.baseDao.getTableData({
			dbName,
			data,
			sortArr: [{
					name: "voucher_date",
					type: "desc"
				},
				{
					name: "create_date",
					type: "desc"
				}
			],
			// 副表
			foreignDB: [{
					dbName: "fin-dictionary",
					localKey: "account_id",
					foreignKey: "_id",
					as: "accounts",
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