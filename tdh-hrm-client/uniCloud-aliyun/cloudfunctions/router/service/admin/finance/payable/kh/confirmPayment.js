module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let { uid } = data;
		let res = { code: 0, msg: 'ok' };

		let {
			payable_id,
			payment_amount,
			payment_date,
			payment_way_id, payment_way_name,			
			remark
		} = data;

		if (vk.pubfn.isNull(payable_id)) return { code: -1, msg: '应付ID不能为空' };
		if (vk.pubfn.isNull(payment_amount) || Number(payment_amount) <= 0) {
			return { code: -1, msg: '付款金额必须大于0' };
		}
		if (vk.pubfn.isNull(payment_date)) return { code: -1, msg: '付款日期不能为空' };

		let payable = await vk.baseDao.findById({ dbName: "fin-payable", id: payable_id });
		if (!payable) return { code: -1, msg: '应付记录不存在' };
		if (payable.locked === 1) return { code: -1, msg: '应付已生成凭证，不能继续付款' };

		let round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
		let amount = round2(payment_amount);
		let unpaid = round2(payable.unpaid_amount || 0);
		if (amount - unpaid > 0.01) {
			return { code: -1, msg: `付款金额不能大于未付金额 ${unpaid}` };
		}

		if (vk.pubfn.isNull(payment_way_name) && payment_way_id) {
			let d = await vk.baseDao.findById({ dbName: "fin-dictionary", id: payment_way_id });
			payment_way_name = d && d.name || "";
		}		

		let paymentTs = typeof payment_date === "number" ? payment_date : new Date(payment_date).getTime();

		res.id = await vk.baseDao.add({
			dbName: "fin-payable-payment",
			dataJson: {
				payable_id,
				payment_amount: amount,
				payment_date: paymentTs,
				payment_way_id, payment_way_name,				
				remark,
				locked: 0,
				create_id: uid
			}
		});

		let paymentList = await db.collection("fin-payable-payment")
			.where({ payable_id, locked: _.neq(1) })
			.get();
		let rows = paymentList.data || [];
		let paid_amount = round2(rows.reduce((s, r) => s + Number(r.payment_amount || 0), 0));
		let lastPaymentDate = rows.reduce((max, r) => Math.max(max, Number(r.payment_date || 0)), 0);

		let payable_amount = round2(payable.payable_amount || 0);
		let unpaid_amount = round2(payable_amount - paid_amount);
		let status = calcPayableStatus(paid_amount, payable_amount);

		let updateData = {
			paid_amount,
			unpaid_amount,
			status,
			payment_date: lastPaymentDate || null,
			update_id: uid,
			update_date: new Date().getTime()
		};
		
		if (!vk.pubfn.isNull(payment_way_id)) {
			updateData.payment_way_id = payment_way_id;
			updateData.payment_way_name = payment_way_name || "";
		}
		
		await vk.baseDao.updateById({
			dbName: "fin-payable",
			id: payable_id,
			dataJson: updateData
		});

		return res;
	}
}

function round2(n) { return Math.round(Number(n || 0) * 100) / 100; }
function calcPayableStatus(paid_amount, payable_amount) {
	let paid = round2(paid_amount);
	let total = round2(payable_amount);
	let unpaid = round2(total - paid);
	if (total <= 0) return 3;
	if (unpaid <= 0) return 3;
	if (paid > 0) return 2;
	return 1;
}