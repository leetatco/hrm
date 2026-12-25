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
		let dbName = "fin-receivable-receipt";
		let receivable_id = data.receivable_id;
		if (vk.pubfn.isNull(receivable_id)) return {
			code: -1,
			msg: 'receivable_id不能为空'
		};
		return await vk.baseDao.getTableData({
			dbName,
			data,
			whereJson: {
				receivable_id
			},
			sortArr: [{
				name: "receipt_date",
				type: "desc"
			}, {
				name: "create_date",
				type: "desc"
			}],
			foreignDB: [
				{
					dbName: "fin-dictionary",
					localKey: "receipt_way_id",
					foreignKey: "_id",
					as: "paymentways",
					limit: 1
				}
			]
		});
	}
}