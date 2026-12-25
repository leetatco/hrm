module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let dbName = "fin-bank-account";
		let { _id } = data;
		if (vk.pubfn.isNull(_id)) return { code: -1, msg: '_id不能为空' };
		await vk.baseDao.deleteById({ dbName, id: _id });
		return { code: 0, msg: 'ok' };
	}
}