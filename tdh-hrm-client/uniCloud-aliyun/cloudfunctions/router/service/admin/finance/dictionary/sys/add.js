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
			type,
			code,
			name,
			status = 1,
			sort = 0,
			remark
		} = data;

		if (vk.pubfn.isNull(type) || vk.pubfn.isNull(code) || vk.pubfn.isNull(name)) {
			return {
				code: -1,
				msg: 'type、code、name 不能为空'
			};
		}

		let checkRes = await vk.baseDao.findByWhereJson({
			dbName,
			whereJson: {
				type,
				code
			}
		});
		if (checkRes) {
			return {
				code: -1,
				msg: '同一类型下字典编码已存在'
			};
		}

		res.id = await vk.baseDao.add({
			dbName,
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