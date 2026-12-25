module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let dbName = "fin-receivable";
		return await vk.baseDao.getTableData({
			dbName,
			data,
			sortArr: [
				{ name: "year", type: "desc" },
				{ name: "month", type: "desc" },
				{ name: "create_date", type: "desc" }
			],
			foreignDB: [
				{
					dbName: "hrm-employees",
					localKey: "owner_id",
					foreignKey: "employee_id",
					as: "employees",
					limit: 1
				},
				{
					dbName: "hrm-companys",
					localKey: "company_id",
					foreignKey: "company_id",
					as: "companys",
					limit: 1
				},
				{
					dbName: "fin-dictionary",
					localKey: "customer_id",
					foreignKey: "_id",
					as: "customers",
					limit: 1
				},
				{
					dbName: "fin-dictionary",
					localKey: "category_id",
					foreignKey: "_id",
					as: "categories",
					limit: 1
				},
				{
					dbName: "fin-dictionary",
					localKey: "receipt_way_id",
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