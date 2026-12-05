// admin/bpmn/application-form/sys/getListToCompensatory.js
// 调休额度来源：hrm-attendance-leavebalance（不再读加班单）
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
			_id,
			year,
			employee_id,
			leave_type_id
		} = data;

		// userInfo.username 即员工工号

		const employeeId = userInfo && userInfo.username || employee_id;
		if (!employeeId) {
			return {
				code: -1,
				msg: '未获取到当前用户工号（userInfo.username）'
			};
		}

		// 默认取当前年度；调用方可显式传 year 覆盖（跨年补调休时传调休日期所在年度）
		const targetYear = parseInt(year, 10) || new Date().getFullYear();
		// 默认只取调休假这一种额度，可传 leave_type_id 覆盖
		const targetLeaveType = leave_type_id || 'compensatory';

		const whereJson = {
			employee_id: employeeId,
			leave_type_id: targetLeaveType,
			year: targetYear,
			status: true
		};
		// 编辑态回显：按 _id 精确定位单条，剩余为 0 也要返回
		if (_id) whereJson._id = _id;

		const balanceRes = await vk.baseDao.selects({
			dbName: 'hrm-attendance-leavebalance',
			whereJson,
			limit: 20
		});

		const balances = balanceRes.rows.map(item => {
			const total = parseInt(item.total_minutes, 10) || 0;
			const used = parseInt(item.used_minutes, 10) || 0;
			return {
				...item,
				leave_type_name: '',
				balance_remaining_minutes: Math.max(total - used, 0),
				remaining_minutes: Math.max(total - used, 0)
			};
		});

		if (!balances.length) {
			return {
				code: 0,
				rows: [],
				total: 0
			};
		}

		let leaveTypeName = '调休假';

		// 2. 已提交、待审批的调休单先预占，避免同一额度被多张待审批单同时占满
		//    审批通过后由审批侧落库扣减；这里只做展示口径上的可用额度
		let pendingMap = {};
		try {
			const ids = balances.map(b => b._id);
			const pendingRes = await db.collection('bpmn-application-form')
				.where({
					form_type_code: 'COMPENSATORY_APPLICATION',
					status: _.in(['approved', 'pending']),
					import_status: 0,
					applicant_id: employeeId
				})
				.field({
					form_data: true
				})
				.get();

			(pendingRes.data || []).forEach(doc => {
				const items = (doc.form_data && doc.form_data.items) || [];
				items.forEach(it => {
					if (!it || ids.indexOf(it.leave_balance_id) === -1) return;
					const deduct = parseFloat(it.deduct_minutes) || 0;
					pendingMap[it.leave_balance_id] = (pendingMap[it.leave_balance_id] || 0) +
						deduct;
				});
			});
		} catch (e) {
			// 查询失败不阻塞额度选择，退化为不扣预占
			pendingMap = {};
		}

		// 3. 组装可用额度
		const rows = balances.map(item => {
			const pending = pendingMap[item._id] || 0;
			const available = Math.max(item.balance_remaining_minutes - pending, 0);
			const displayName = `${leaveTypeName} ${item.year} 剩余${item.balance_remaining_minutes}分钟` +
				(pending > 0 ? `（待审批占用${pending}分钟，可用${available}分钟）` : '');

			return {
				...item,
				leave_type_id: item.leave_type_id || targetLeaveType,
				leave_type_name: leaveTypeName,
				pending_minutes: pending,
				available_minutes: available,
				// 前端统一按 remaining_minutes 做上限校验
				remaining_minutes: available,
				display_name: displayName
			};
		});

		// 非编辑态下过滤掉已无可用额度的记录
		const finalRows = _id ? rows : rows.filter(r => r.remaining_minutes > 0);

		return {
			code: 0,
			rows: finalRows,
			total: finalRows.length
		};
	}
};