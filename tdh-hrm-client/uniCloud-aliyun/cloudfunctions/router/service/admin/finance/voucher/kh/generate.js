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
			source_type, // ar / ap
			source_ids = [], // 应收/应付主表 _id 数组
			account_id, // 日记账账户
			summary = "",
			voucher_date
		} = data;

		if (!["ar", "ap"].includes(source_type)) {
			return {
				code: -1,
				msg: 'source_type 只能是 ar 或 ap'
			};
		}
		if (!Array.isArray(source_ids) || source_ids.length === 0) {
			return {
				code: -1,
				msg: '请至少选择一条记录'
			};
		}
		if (vk.pubfn.isNull(account_id)) {
			return {
				code: -1,
				msg: '请选择日记账账户'
			};
		}

		// 账户校验
		let account = await vk.baseDao.findById({
			dbName: "fin-dictionary",
			id: account_id
		});
		if (!account || account.type !== "payment_way") {
			return {
				code: -1,
				msg: '日记账账户不存在或类型不正确'
			};
		}

		let mainDbName = source_type === "ar" ? "fin-receivable" : "fin-payable";
		let recordDbName = source_type === "ar" ? "fin-receivable-receipt" : "fin-payable-payment";
		let recordFk = source_type === "ar" ? "receivable_id" : "payable_id";
		let recordAmountKey = source_type === "ar" ? "receipt_amount" : "payment_amount";
		let recordDateKey = source_type === "ar" ? "receipt_date" : "payment_date";
		let partyIdKey = source_type === "ar" ? "customer_id" : "supplier_id";
		let partyNameKey = source_type === "ar" ? "customer_name" : "supplier_name";
		let biz_type = source_type === "ar" ? 1 : 2; // 1 收款 2 付款

		// 查主表
		let mainList = [];
		for (let id of source_ids) {
			let main = await vk.baseDao.findById({
				dbName: mainDbName,
				id
			});
			if (!main) return {
				code: -1,
				msg: `来源记录不存在：${id}`
			};
			if (main.locked === 1) return {
				code: -1,
				msg: `记录已生成凭证：${id}`
			};
			mainList.push(main);
		}

		// 查各主表未锁定的收/付款记录
		let detailRows = [];
		let total_amount = 0;
		let round2 = (n) => Math.round(Number(n || 0) * 100) / 100;

		let expectedStatus = source_type === "ar" ? 4 : 3; // 应收已收款=4，应付已付款=3

		for (let main of mainList) {

			if (main.locked === 1) {
				return {
					code: -1,
					msg: `记录已生成凭证：${main._id}`
				};
			}
			if (main.status !== expectedStatus) {
				return {
					code: -1,
					msg: source_type === "ar" ?
						"只有已收款的应收记录才能生成凭证，请先收齐款项" :
						"只有已付款的应付记录才能生成凭证，请先付清款项"
				};
			}

			let recordRes = await db.collection(recordDbName)
				.where({
					[recordFk]: main._id,
					locked: _.neq(1)
				})
				.get();
			let records = recordRes.data || [];
			if (records.length === 0) {
				return {
					code: -1,
					msg: `记录 ${main._id} 没有可生成凭证的收付款记录`
				};
			}
			for (let r of records) {
				let amount = round2(r[recordAmountKey] || 0);
				total_amount = round2(total_amount + amount);
				detailRows.push({
					source_type,
					source_id: main._id,
					record_id: r._id,
					party_id: main[partyIdKey] || "",
					party_name: main[partyNameKey] || "",
					amount,
					remark: r.remark || ""
				});
			}
		}

		if (detailRows.length === 0) {
			return {
				code: -1,
				msg: '没有可生成凭证的明细'
			};
		}

		let voucherNo = genVoucherNo();
		let voucherTs = voucher_date ?
			(typeof voucher_date === "number" ? voucher_date : new Date(voucher_date).getTime()) :
			new Date().getTime();

		// 插入凭证主表
		let voucherId = await vk.baseDao.add({
			dbName: "fin-cash-voucher",
			dataJson: {
				voucher_no: voucherNo,
				voucher_date: voucherTs,
				account_id,
				account_name: account.name || "",
				biz_type,
				source_type,
				source_count: mainList.length,
				total_amount,
				summary,
				from_ar_ap: 1,
				voucher_color: "lightyellow",
				status: 1,
				create_id: uid,
				update_id: uid,
				update_date: new Date().getTime()
			}
		});

		// 插入凭证明细
		for (let d of detailRows) {
			await vk.baseDao.add({
				dbName: "fin-cash-voucher-detail",
				dataJson: {
					voucher_id: voucherId,
					source_type: d.source_type,
					source_id: d.source_id,
					record_id: d.record_id,
					party_id: d.party_id,
					party_name: d.party_name,
					amount: d.amount,
					remark: d.remark
				}
			});
		}

		// 回写主表和收付款记录
		for (let main of mainList) {
			await vk.baseDao.updateById({
				dbName: mainDbName,
				id: main._id,
				dataJson: {
					voucher_id: voucherId,
					voucher_no: voucherNo,
					locked: 1,
					update_id: uid,
					update_date: new Date().getTime()
				}
			});
		}
		for (let d of detailRows) {
			await vk.baseDao.updateById({
				dbName: recordDbName,
				id: d.record_id,
				dataJson: {
					voucher_id: voucherId,
					locked: 1
				}
			});
		}

		res.id = voucherId;
		res.voucher_no = voucherNo;
		res.total_amount = total_amount;
		return res;
	}
}

function genVoucherNo() {
	let d = new Date();
	let pad = (n) => String(n).padStart(2, "0");
	let base =
		`V${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
	let rand = Math.floor(Math.random() * 900 + 100);
	return `${base}${rand}`;
}