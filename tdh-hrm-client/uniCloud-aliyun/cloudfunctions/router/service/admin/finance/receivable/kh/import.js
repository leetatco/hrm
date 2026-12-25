module.exports = {
	/**
	 * 批量导入应收
	 * @url admin/finance/receivable/sys/import
	 * data: { items: [ { owner_name, year, month, customer_name, company_name, category_name, detail, reconcile_amount, add_order_amount, tax_amount, add_order_repay, other_amount, invoice_date, receipt_way_name, remark } ] }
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
		let parseDate = (v) => {
			if (!v) return null;
			if (typeof v === 'number') return v;
			let s = String(v).trim().replace(/\./g, '-').replace(/\//g, '-');
			let t = new Date(s).getTime();
			return isNaN(t) ? null : t;
		};

		// 缓存，减少查询
		let empCache = {};
		let dictCache = {}; // key: type + '|' + name
		let companyCache = {};

		let findEmployee = async (nameOrId) => {
			if (!nameOrId) return null;
			let key = String(nameOrId).trim();
			if (empCache[key] !== undefined) return empCache[key];
			let row = await vk.baseDao.findByWhereJson({
				dbName: "hrm-employees",
				whereJson: _.or([{
						employee_id: key
					},
					{
						employee_name: key
					}
				])
			});
			empCache[key] = row || null;
			return empCache[key];
		};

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

		let findCompany = async (name) => {
			if (!name) return null;
			let key = String(name).trim();
			if (companyCache[key] !== undefined) return companyCache[key];
			let row = await vk.baseDao.findByWhereJson({
				dbName: "hrm-companys",
				whereJson: {
					company_name: key
				}
			});
			companyCache[key] = row || null;
			return companyCache[key];
		};

		let errors = [];
		let dataList = [];

		for (let i = 0; i < items.length; i++) {
			let row = items[i];
			let line = i + 2; // Excel 第 1 行是表头，数据从第 2 行开始

			let owner_name = row.owner_name || row.owner_id || "";
			let year = toNumber(row.year);
			let month = toNumber(row.month);
			let customer_name = row.customer_name || "";
			let company_name = row.company_name || "";
			let category_name = row.category_name || "";
			let receipt_way_name = row.receipt_way_name || "";
			let reconcile_amount = toNumber(row.reconcile_amount);

			if (vk.pubfn.isNull(owner_name)) {
				errors.push(`第${line}行：负责人不能为空`);
				continue;
			}
			if (!year) {
				errors.push(`第${line}行：年份不能为空`);
				continue;
			}
			if (!month || month < 1 || month > 12) {
				errors.push(`第${line}行：月份不正确`);
				continue;
			}
			if (vk.pubfn.isNull(customer_name)) {
				errors.push(`第${line}行：客户名称不能为空`);
				continue;
			}
			if (vk.pubfn.isNull(category_name)) {
				errors.push(`第${line}行：款项分类不能为空`);
				continue;
			}
			if (vk.pubfn.isNull(row.reconcile_amount)) {
				errors.push(`第${line}行：对帐原数不能为空`);
				continue;
			}

			let emp = await findEmployee(owner_name);
			if (!emp) {
				errors.push(`第${line}行：负责人不存在（${owner_name}）`);
				continue;
			}

			let customer = await findDict("customer", customer_name);
			if (!customer) {
				errors.push(`第${line}行：客户不存在（${customer_name}）`);
				continue;
			}

			let category = await findDict("receivable_category", category_name);
			if (!category) {
				errors.push(`第${line}行：款项分类不存在（${category_name}）`);
				continue;
			}

			let company = null;
			if (company_name) {
				company = await findCompany(company_name);
				if (!company) {
					errors.push(`第${line}行：合作公司不存在（${company_name}）`);
					continue;
				}
			}

			let way = null;
			if (receipt_way_name) {
				way = await findDict("payment_way", receipt_way_name);
				if (!way) {
					errors.push(`第${line}行：收款途径不存在（${receipt_way_name}）`);
					continue;
				}
			}

			let add_order_amount = toNumber(row.add_order_amount);
			let tax_amount = toNumber(row.tax_amount);
			let add_order_repay = toNumber(row.add_order_repay);
			let other_amount = toNumber(row.other_amount);
			let receivable_amount = round2(reconcile_amount + add_order_amount + tax_amount + add_order_repay +
				other_amount);
			let invoice_date = parseDate(row.invoice_date);

			let status = 1;
			if (invoice_date) status = 2; // 未收款

			dataList.push({
				owner_id: emp.employee_id,
				year,
				month,
				customer_id: customer._id,
				customer_name: customer.name,
				company_id: company ? company.company_id : "",
				company_name: company ? company.company_name : "",
				category_id: category._id,
				category_name: category.name,
				detail: row.detail || "",
				reconcile_amount: round2(reconcile_amount),
				add_order_amount: round2(add_order_amount),
				tax_amount: round2(tax_amount),
				add_order_repay: round2(add_order_repay),
				other_amount: round2(other_amount),
				receivable_amount,
				received_amount: 0,
				unreceived_amount: receivable_amount,
				status,
				invoice_date,
				receipt_way_id: way ? way._id : "",
				receipt_way_name: way ? way.name : "",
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

		// 分批插入
		const batchSize = 100;
		for (let i = 0; i < dataList.length; i += batchSize) {
			let batch = dataList.slice(i, i + batchSize);
			for (let d of batch) {
				await vk.baseDao.add({
					dbName: "fin-receivable",
					dataJson: d
				});
			}
		}

		res.count = dataList.length;
		return res;
	}
}