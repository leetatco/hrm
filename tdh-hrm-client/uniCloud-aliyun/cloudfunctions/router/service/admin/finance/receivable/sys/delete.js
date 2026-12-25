module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let dbName = "fin-receivable";
		let { _id } = data;
		if (vk.pubfn.isNull(_id)) return { code: -1, msg: '_id不能为空' };

		let old = await vk.baseDao.findById({ dbName, id: _id });
		if (!old) return { code: -1, msg: '应收记录不存在' };
		if (old.locked === 1) return { code: -1, msg: '已生成凭证，不能删除' };

		// 同时删除未锁定的收款记录
		await vk.baseDao.del({
			dbName: "fin-receivable-receipt",
			whereJson: { receivable_id: _id, locked: _.neq(1) }
		});

		await vk.baseDao.deleteById({ dbName, id: _id });
		return { code: 0, msg: 'ok' };
	}
}