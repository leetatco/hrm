module.exports = {
	/**
	 * 批量导入应付
	 * @url admin/finance/payable/sys/import
	 * data: { items: [ { year, month, supplier_name, original_8011, reconcile_amount, sponsor_amount, fine_amount, invoice_type_name, payment_way_name, remark } ] }
	 */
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
			msg: 'ok',
			count: 0
		};

		let items = data.items || [];
		if (!Array.isArray(items) || items.length === 0) {
			return {
				code: -1,
				msg: '导入数据为空'
			};
		}

		let round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
		let toNumber = (v) => {
			if (v === null || v === undefined || v === '') return 0;
			let s = String(v).replace(/,/g, '').trim();
			let n = Number(s);
			return isNaN(n) ? 0 : n;
		};

		let dictCache = {};
		let findDict = async (type, name) => {
			if (!name) return null;
			let key = type + '|' + String(name).trim();
			if (dictCache[key] !== undefined) return dictCache[key];
			let row = await vk.baseDao.findByWhereJson({
				dbName: "fin-dictionary",
				whereJson: {
					type,
					name: String(name).trim()
				}
			});
			dictCache[key] = row || null;
			return dictCache[key];
		};

		let errors = [];
		let dataList = [];

		for (let i = 0; i < items.length; i++) {
			let row = items[i];
			let line = i + 2;

			let year = toNumber(row.year);
			let month = toNumber(row.month);
			let supplier_name = row.supplier_name || "";
			let invoice_type_name = row.invoice_type_name || "";
			let payment_way_name = row.payment_way_name || "";

			if (!year) {
				errors.push(`第${line}行：年份不能为空`);
				continue;
			}
			if (!month || month < 1 || month > 12) {
				errors.push(`第${line}行：月份不正确`);
				continue;
			}
			if (vk.pubfn.isNull(supplier_name)) {
				errors.push(`第${line}行：供应商不能为空`);
				continue;
			}
			if (vk.pubfn.isNull(row.reconcile_amount)) {
				errors.push(`第${line}行：对帐金额不能为空`);
				continue;
			}

			let supplier = await findDict("supplier", supplier_name);
			if (!supplier) {
				errors.push(`第${line}行：供应商不存在（${supplier_name}）`);
				continue;
			}

			let invoiceType = null;
			if (invoice_type_name) {
				invoiceType = await findDict("invoice_type", invoice_type_name);
				if (!invoiceType) {
					errors.push(`第${line}行：开票类型不存在（${invoice_type_name}）`);
					continue;
				}
			}

			let way = null;
			if (payment_way_name) {
				way = await findDict("payment_way", payment_way_name);
				if (!way) {
					errors.push(`第${line}行：付款途径不存在（${payment_way_name}）`);
					continue;
				}
			}

			let original_8011 = toNumber(row.original_8011);
			let reconcile_amount = toNumber(row.reconcile_amount);
			let sponsor_amount = toNumber(row.sponsor_amount);
			let fine_amount = toNumber(row.fine_amount);
			let payable_amount = round2(reconcile_amount - sponsor_amount - fine_amount);

			dataList.push({
				year,
				month,
				supplier_id: supplier._id,
				supplier_name: supplier.name,
				original_8011: round2(original_8011),
				reconcile_amount: round2(reconcile_amount),
				sponsor_amount: round2(sponsor_amount),
				fine_amount: round2(fine_amount),
				payable_amount,
				paid_amount: 0,
				unpaid_amount: payable_amount,
				status: 1,
				invoice_type_id: invoiceType ? invoiceType._id : "",
				invoice_type_name: invoiceType ? invoiceType.name : "",
				payment_way_id: way ? way._id : "",
				payment_way_name: way ? way.name : "",
				remark: row.remark || "",
				locked: 0,
				update_id: uid,
				update_date: new Date().getTime()
			});
		}

		if (errors.length > 0) {
			let msg = errors.slice(0, 10).join('\n');
			if (errors.length > 10) msg += `\n...还有${errors.length - 10}条错误`;
			return {
				code: -1,
				msg,
				errors
			};
		}

		const batchSize = 100;
		for (let i = 0; i < dataList.length; i += batchSize) {
			let batch = dataList.slice(i, i + batchSize);
			for (let d of batch) {
				await vk.baseDao.add({
					dbName: "fin-payable",
					dataJson: d
				});
			}
		}

		res.count = dataList.length;
		return res;
	}
}