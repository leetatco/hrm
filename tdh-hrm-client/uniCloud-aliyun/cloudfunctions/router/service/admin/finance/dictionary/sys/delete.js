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
		let res = {
			code: 0,
			msg: 'ok'
		};
		let dbName = "fin-dictionary";
		let {
			_id
		} = data;
		if (vk.pubfn.isNull(_id)) return {
			code: -1,
			msg: '_id不能为空'
		};

		await vk.baseDao.deleteById({
			dbName,
			id: _id
		});
		return res;
	}
}