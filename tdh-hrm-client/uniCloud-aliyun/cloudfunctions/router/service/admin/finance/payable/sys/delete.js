module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let dbName = "fin-payable";
		let { _id } = data;
		if (vk.pubfn.isNull(_id)) return { code: -1, msg: '_id不能为空' };

		let old = await vk.baseDao.findById({ dbName, id: _id });
		if (!old) return { code: -1, msg: '应付记录不存在' };
		if (old.locked === 1) return { code: -1, msg: '已生成凭证，不能删除' };

		await vk.baseDao.del({
			dbName: "fin-payable-payment",
			whereJson: { payable_id: _id, locked: _.neq(1) }
		});

		await vk.baseDao.deleteById({ dbName, id: _id });
		return { code: 0, msg: 'ok' };
	}
}