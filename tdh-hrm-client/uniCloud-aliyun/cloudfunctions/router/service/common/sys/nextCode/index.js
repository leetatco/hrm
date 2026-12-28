module.exports = {
	/**
	 * 通用获取下一个编码
	 * @url admin/finance/pub/getNextCode
	 * data: {
	 *   dbName: "fin-dictionary",
	 *   fieldName: "code",
	 *   digits: 3,
	 *   whereJson: { type: "customer" },
	 *   prefix: ""
	 * }
	 * res: { code: 0, msg: "ok", nextCode: "001" }
	 */
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;

		let {
			dbName,
			fieldName,
			digits = 3,
			whereJson = {},
			prefix = ""
		} = data;

		if (vk.pubfn.isNull(dbName) || vk.pubfn.isNull(fieldName)) {
			return { code: -1, msg: "dbName、fieldName 不能为空" };
		}

		// 合并业务过滤条件 + 编码字段存在
		let where = {};
		Object.keys(whereJson || {}).forEach(k => {
			where[k] = whereJson[k];
		});
		if (!where[fieldName]) {
			where[fieldName] = _.exists(true);
		}

		let list = await db.collection(dbName)
			.where(where)
			.field({ [fieldName]: true })
			.limit(1000)
			.get();

		let max = 0;
		let reg = new RegExp(prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(\\d+)$");

		for (let row of list.data || []) {
			let val = String(row[fieldName] || "").trim();
			let m = val.match(reg);
			if (m) {
				let n = Number(m[1]);
				if (!isNaN(n) && n > max) max = n;
			}
		}

		let nextCode = prefix + String(max + 1).padStart(Number(digits) || 3, "0");

		return {
			code: 0,
			msg: "ok",
			nextCode
		};
	}
}