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
		let {
			uid
		} = data;
		let res = {
			code: 0,
			msg: 'ok'
		};
		let dbName = "fin-dictionary";

		let {
			_id,
			type,
			code,
			name,
			status,
			sort,
			remark
		} = data;
		if (vk.pubfn.isNull(_id)) return {
			code: -1,
			msg: '_id不能为空'
		};

		if (type && code) {
			let checkRes = await vk.baseDao.findByWhereJson({
				dbName,
				whereJson: {
					type,
					code
				}
			});
			if (checkRes && checkRes._id !== _id) {
				return {
					code: -1,
					msg: '同一类型下字典编码已存在'
				};
			}
		}

		await vk.baseDao.updateById({
			dbName,
			id: _id,
			dataJson: {
				type,
				code,
				name,
				status,
				sort,
				remark,
				update_id: uid,
				update_date: new Date().getTime()
			}
		});
		return res;
	}
}