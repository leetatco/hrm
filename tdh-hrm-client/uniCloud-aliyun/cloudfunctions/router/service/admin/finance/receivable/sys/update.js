module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db, _ } = util;
		let { uid } = data;
		let res = { code: 0, msg: 'ok' };
		let dbName = "fin-receivable";

		let { _id } = data;
		if (vk.pubfn.isNull(_id)) return { code: -1, msg: '_id不能为空' };

		let old = await vk.baseDao.findById({ dbName, id: _id });
		if (!old) return { code: -1, msg: '应收记录不存在' };
		if (old.locked === 1) return { code: -1, msg: '已生成凭证，不能编辑' };

		let {
			owner_id, year, month,
			customer_id, customer_name,
			company_id, company_name,
			category_id, category_name,
			detail,
			reconcile_amount = 0,
			add_order_amount = 0,
			tax_amount = 0,
			add_order_repay = 0,
			other_amount = 0,
			invoice_date,
			receipt_way_id, receipt_way_name,
			remark
		} = data;

		if (owner_id) {
			let emp = await vk.baseDao.findByWhereJson({
				dbName: "hrm-employees",
				whereJson: { employee_id: owner_id }
			});
			if (!emp) return { code: -1, msg: '负责人工号不存在' };
		}

		if (vk.pubfn.isNull(customer_name) && customer_id) {
			let d = await vk.baseDao.findById({ dbName: "fin-dictionary", id: customer_id });
			customer_name = d && d.name || "";
		}
		if (vk.pubfn.isNull(company_name) && company_id) {
			let d = await vk.baseDao.findByWhereJson({ dbName: "hrm-companys", whereJson: { company_id } });
			company_name = d && d.company_name || "";
		}
		if (vk.pubfn.isNull(category_name) && category_id) {
			let d = await vk.baseDao.findById({ dbName: "fin-dictionary", id: category_id });
			category_name = d && d.name || "";
		}
		if (vk.pubfn.isNull(receipt_way_name) && receipt_way_id) {
			let d = await vk.baseDao.findById({ dbName: "fin-dictionary", id: receipt_way_id });
			receipt_way_name = d && d.name || "";
		}

		let round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
		let receivable_amount = round2(
			Number(reconcile_amount) + Number(add_order_amount) + Number(tax_amount)
			+ Number(add_order_repay) + Number(other_amount)
		);
		let received_amount = round2(old.received_amount || 0);
		let unreceived_amount = round2(receivable_amount - received_amount);
		let status = calcStatus(invoice_date || old.invoice_date, received_amount, receivable_amount);
		let invoiceTs = toTimestamp(invoice_date);

		await vk.baseDao.updateById({
			dbName,
			id: _id,
			dataJson: {
				owner_id, year: Number(year), month: Number(month),
				customer_id, customer_name,
				company_id, company_name,
				category_id, category_name,
				detail,
				reconcile_amount: round2(reconcile_amount),
				add_order_amount: round2(add_order_amount),
				tax_amount: round2(tax_amount),
				add_order_repay: round2(add_order_repay),
				other_amount: round2(other_amount),
				receivable_amount,
				received_amount,
				unreceived_amount,
				status,
				invoice_date: invoiceTs,
				receipt_way_id, receipt_way_name,
				remark,
				update_id: uid,
				update_date: new Date().getTime()
			}
		});
		return res;
	}
}

function round2(n) { return Math.round(Number(n || 0) * 100) / 100; }
function toTimestamp(v) {
	if (!v) return null;
	if (typeof v === "number") return v;
	let t = new Date(v).getTime();
	return isNaN(t) ? null : t;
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