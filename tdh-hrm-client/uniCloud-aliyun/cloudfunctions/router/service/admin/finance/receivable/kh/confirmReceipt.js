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

		let {
			receivable_id,
			receipt_amount,
			receipt_date,
			receipt_way_id,
			receipt_way_name,
			remark
		} = data;

		if (vk.pubfn.isNull(receivable_id)) return {
			code: -1,
			msg: '应收ID不能为空'
		};
		if (vk.pubfn.isNull(receipt_amount) || Number(receipt_amount) <= 0) {
			return {
				code: -1,
				msg: '收款金额必须大于0'
			};
		}
		if (vk.pubfn.isNull(receipt_date)) return {
			code: -1,
			msg: '收款日期不能为空'
		};

		let receivable = await vk.baseDao.findById({
			dbName: "fin-receivable",
			id: receivable_id
		});
		if (!receivable) return {
			code: -1,
			msg: '应收记录不存在'
		};
		if (receivable.locked === 1) return {
			code: -1,
			msg: '应收已生成凭证，不能继续收款'
		};

		let round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
		let amount = round2(receipt_amount);
		let unreceived = round2(receivable.unreceived_amount || 0);
		if (amount - unreceived > 0.01) {
			return {
				code: -1,
				msg: `收款金额不能大于未收金额 ${unreceived}`
			};
		}

		// 冗余名称兜底
		if (vk.pubfn.isNull(receipt_way_name) && receipt_way_id) {
			let d = await vk.baseDao.findById({
				dbName: "fin-dictionary",
				id: receipt_way_id
			});
			receipt_way_name = d && d.name || "";
		}

		let receiptTs = typeof receipt_date === "number" ? receipt_date : new Date(receipt_date).getTime();

		// 插入收款记录
		res.id = await vk.baseDao.add({
			dbName: "fin-receivable-receipt",
			dataJson: {
				receivable_id,
				receipt_amount: amount,
				receipt_date: receiptTs,
				receipt_way_id,
				receipt_way_name,
				remark,
				locked: 0,
				create_id: uid
			}
		});

		// 汇总未锁定收款记录
		let receiptList = await db.collection("fin-receivable-receipt")
			.where({
				receivable_id,
				locked: _.neq(1)
			})
			.get();
		let rows = receiptList.data || [];
		let received_amount = round2(rows.reduce((s, r) => s + Number(r.receipt_amount || 0), 0));
		let lastReceiptDate = rows.reduce((max, r) => Math.max(max, Number(r.receipt_date || 0)), 0);

		let receivable_amount = round2(receivable.receivable_amount || 0);
		let unreceived_amount = round2(receivable_amount - received_amount);
		let status = calcStatus(receivable.invoice_date, received_amount, receivable_amount);
		
		let updateData = {
			received_amount,
			unreceived_amount,
			status,
			receipt_date: lastReceiptDate || null,
			update_id: uid,
			update_date: new Date().getTime()
		};
		
		// 本次选了收款途径才回写，未选保留原值
		if (!vk.pubfn.isNull(receipt_way_id)) {
			updateData.receipt_way_id = receipt_way_id;
			updateData.receipt_way_name = receipt_way_name || "";
		}
		
		await vk.baseDao.updateById({
			dbName: "fin-receivable",
			id: receivable_id,
			dataJson: updateData
		});

		return res;
	}
}

function round2(n) {
	return Math.round(Number(n || 0) * 100) / 100;
}

function calcStatus(invoice_date, received_amount, receivable_amount) {
	let rec = round2(received_amount);
	let total = round2(receivable_amount);
	let un = round2(total - rec);
	if (total > 0 && un <= 0) return 4;
	if (rec > 0) return 3;
	if (invoice_date) return 2;
	return 1;
}