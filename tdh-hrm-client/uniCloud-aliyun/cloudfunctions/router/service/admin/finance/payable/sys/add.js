module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let { uid } = data;
		let res = { code: 0, msg: 'ok' };
		let dbName = "fin-payable";

		let {
			year, month,
			supplier_id, supplier_name,
			original_8011 = 0,
			reconcile_amount = 0,
			sponsor_amount = 0,
			fine_amount = 0,
			invoice_type_id, invoice_type_name,
			payment_way_id, payment_way_name,
			remark
		} = data;

		if (vk.pubfn.isNull(year) || vk.pubfn.isNull(month)
			|| vk.pubfn.isNull(supplier_id) || vk.pubfn.isNull(reconcile_amount)) {
			return { code: -1, msg: '年份、月份、供应商、对帐金额不能为空' };
		}

		if (vk.pubfn.isNull(supplier_name) && supplier_id) {
			let d = await vk.baseDao.findById({ dbName: "fin-dictionary", id: supplier_id });
			supplier_name = d && d.name || "";
		}
		if (vk.pubfn.isNull(invoice_type_name) && invoice_type_id) {
			let d = await vk.baseDao.findById({ dbName: "fin-dictionary", id: invoice_type_id });
			invoice_type_name = d && d.name || "";
		}
		if (vk.pubfn.isNull(payment_way_name) && payment_way_id) {
			let d = await vk.baseDao.findById({ dbName: "fin-dictionary", id: payment_way_id });
			payment_way_name = d && d.name || "";
		}

		let round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
		let payable_amount = round2(
			Number(reconcile_amount) - Number(sponsor_amount) - Number(fine_amount)
		);
		let paid_amount = 0;
		let unpaid_amount = round2(payable_amount - paid_amount);
		let status = calcPayableStatus(paid_amount, payable_amount);

		res.id = await vk.baseDao.add({
			dbName,
			dataJson: {
				year: Number(year), month: Number(month),
				supplier_id, supplier_name,
				original_8011: round2(original_8011),
				reconcile_amount: round2(reconcile_amount),
				sponsor_amount: round2(sponsor_amount),
				fine_amount: round2(fine_amount),
				payable_amount,
				paid_amount,
				unpaid_amount,
				status,
				invoice_type_id, invoice_type_name,
				payment_way_id, payment_way_name,
				remark,
				locked: 0,
				update_id: uid,
				update_date: new Date().getTime()
			}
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