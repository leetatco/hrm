// admin/hrm/attendance/sys/calcMonthlyAttendance
module.exports = {
	main: async (event) => {
		const {
			data = {}, util
		} = event;
		const {
			vk,
			db,
			_
		} = util;
		const {
			attendance_ym,
			employee_ids = []
		} = data;

		if (!attendance_ym) {
			return {
				code: -1,
				msg: '考勤月份不能为空'
			};
		}

		const [yearStr, monthStr] = attendance_ym.split('-');
		const year = parseInt(yearStr);
		const month = parseInt(monthStr);
		if (!year || !month || month < 1 || month > 12) {
			return {
				code: -1,
				msg: '考勤月份格式不正确，应为 yyyy-MM'
			};
		}

		// ========== 1. 考勤参数 ==========
		const paramsRes = await vk.callFunction({
			url: 'admin/hrm/attendance/pub/getParams',
			data: {}
		});
		const params = paramsRes.code === 0 ? paramsRes.rows : {};

		// ========== 2. 统计周期 ==========
		const periodRange = getMonthlyPeriodRange(year, month, params);
		console.log('[统计周期]', periodRange.startStr, '~', periodRange.endStr);

		// ========== 3. 员工列表 ==========
		let allEmployees = [];
		if (employee_ids.length > 0) {
			allEmployees = employee_ids;
		} else {
			const empRes = await vk.baseDao.select({
				dbName: 'hrm-employees',
				whereJson: {
					status: 1
				},
				fieldJson: {
					employee_id: true
				},
				pageSize: -1
			});
			allEmployees = empRes.rows.map(e => e.employee_id);
		}

		if (allEmployees.length === 0) {
			return {
				code: -1,
				msg: '没有需要汇总的员工'
			};
		}
		console.log('[员工数]', allEmployees.length);

		// ========== 4. 按日期区间批量查日考勤 ==========
		const startTs = new Date(periodRange.startStr + 'T00:00:00').getTime();
		const endTs = new Date(periodRange.endStr + 'T23:59:59.999').getTime();

		// 增加条件：只查当前员工的日考勤
		const whereJson = {
			attendance_date: _.gte(startTs).and(_.lte(endTs))
		};
		if (allEmployees && allEmployees.length > 0) {
			whereJson.employee_id = _.in(allEmployees);
		}

		const dailyRes = await vk.myfn.selectAll(util, 'hrm-attendance-daily', whereJson, {
			pageSize: 1000
		});

		console.log('[日考勤记录数]', dailyRes.rows.length);

		const dailyMap = {};
		const empGroupMap = {};
		for (const row of dailyRes.rows) {
			if (!dailyMap[row.employee_id]) dailyMap[row.employee_id] = [];
			dailyMap[row.employee_id].push(row);
			if (row.attendance_group_id) {
				empGroupMap[row.employee_id] = row.attendance_group_id;
			}
		}
		const employeesWithDaily = Object.keys(dailyMap);

		// ========== 5. 预加载员工基础信息 ==========
		const empInfoMap = await loadEmployeeInfoMap(util, allEmployees);

		// ========== 6. 预加载定薪信息（主要拿 rest_type） ==========
		const salaryMap = await loadSalaryMap(util, allEmployees, empInfoMap);

		// ========== 7. 预加载考勤组及日历映射 ==========
		const {
			groupCalendarMap,
			calendarDetailsMap,
			groupMap
		} = await loadGroupAndCalendarMap(
			util, empGroupMap, periodRange.startStr, periodRange.endStr
		);

		// ========== 8. 预加载已有月汇总 ==========
		const existMonthlyMap = await loadExistMonthlyMap(util, allEmployees, attendance_ym);

		// ========== 9. 预加载豁免规则 ==========
		const employeesWithoutDaily = allEmployees.filter(id => !employeesWithDaily.includes(id));
		let exemptionMap = {};
		if (employeesWithoutDaily.length > 0) {
			exemptionMap = await buildExemptionMapForMonthly(
				util, employeesWithoutDaily, periodRange.startStr, periodRange.endStr
			);
		}

		// ========== 10. 逐员工汇总 ==========
		const stats = {
			total: 0,
			normalCount: 0,
			exemptedCount: 0,
			skippedSigned: 0,
			errors: []
		};
		const addList = [];
		const updateList = [];
		
		// 10.1 属于豁免的员工
		for (const empId of employeesWithoutDaily) {
			stats.total++;
			try {
				const rules = exemptionMap[empId] || [];
				let exempted = false;
				let exemptionReason = '';
				for (const rule of rules) {
					const endDate = rule.end_date || '9999-12-31';
					if (rule.start_date <= periodRange.startStr && endDate >= periodRange.endStr) {
						exempted = true;
						exemptionReason = rule.reason || '考勤豁免';
						break;
					}
				}
				if (!exempted) continue;
		
				const empInfo = empInfoMap[empId] || {};
				const salaryInfo = salaryMap[empId] || {};
				const existRec = existMonthlyMap[empId];
		
				if (existRec && existRec.sign_status === 1) {
					stats.skippedSigned++;
					stats.exemptedCount++;
					continue;
				}
		
				const record = buildExemptedRecord({
					empId,
					empInfo,
					salaryInfo,
					attendance_ym,
					periodRange,
					exemptionReason
				});
		
				if (existRec) {
					updateList.push({
						_id: existRec._id,
						record
					});
				} else {
					addList.push(record);
				}
				stats.exemptedCount++;
			} catch (e) {
				stats.errors.push({
					empId,
					error: e.message
				});
				console.error(`[豁免补记录异常] ${empId}:`, e.message);
			}
		}

		// 10.2 有日考勤的员工
		for (const empId of employeesWithDaily) {
			stats.total++;
			try {
				const rows = dailyMap[empId] || [];
				const empInfo = empInfoMap[empId] || {};
				const salaryInfo = salaryMap[empId] || {};
				const existRec = existMonthlyMap[empId];

				const groupId = empGroupMap[empId];
				const calendarCode = groupCalendarMap[groupId];
				const calendarDetails = calendarDetailsMap[calendarCode] || [];

				// 员工合同休息制度（从定薪表拿，取不到默认双休）
				const contractRestType = salaryInfo.rest_type || 'DOUBLE_OFF';

				const groupInfo = groupMap[groupId] || {};

				const record = buildMonthlyRecord({
					empId,
					empInfo,
					salaryInfo,
					rows,
					attendance_ym,
					periodRange,
					params,
					contractRestType,
					calendarDetails,
					calendarCode,
					groupInfo
				});

				if (existRec && existRec.sign_status === 1) {
					stats.skippedSigned++;
					delete record.contract_days;
					delete record.diff_days;
					delete record.sign_status;
					updateList.push({
						_id: existRec._id,
						record
					});
				} else if (existRec) {
					updateList.push({
						_id: existRec._id,
						record
					});
				} else {
					addList.push(record);
				}
				stats.normalCount++;
			} catch (e) {
				stats.errors.push({
					empId,
					error: e.message
				});
				console.error(`[月汇总异常] ${empId}:`, e.message);
			}
		}		

		console.log('[计算完成] addList:', addList.length, 'updateList:', updateList.length);

		// ========== 11. 批量写入 ==========
		if (addList.length > 0) await batchAdd(util, addList);
		if (updateList.length > 0) await batchUpdate(util, updateList);

		const msg = stats.exemptedCount > 0 ?
			`成功汇总 ${attendance_ym} 共 ${stats.normalCount} 名员工，豁免 ${stats.exemptedCount} 人` :
			`成功汇总 ${attendance_ym} 共 ${stats.normalCount} 名员工`;

		return {
			code: 0,
			msg,
			total: stats.normalCount,
			exemptedCount: stats.exemptedCount,
			stats
		};
	}
};

// ==================== 构建正常月汇总记录 ====================
function buildMonthlyRecord({
	empId,
	empInfo,
	salaryInfo,
	rows,
	attendance_ym,
	periodRange,
	params,
	contractRestType,
	calendarDetails,
	calendarCode,
	groupInfo
}) {
	const salaryType = salaryInfo.salary_type || empInfo.salary_type || 1;
	const salary = salaryInfo.total_salary || empInfo.salary || 0;
	const card = empInfo.card || '';
	const employeeName = empInfo.employee_name || '';
	const company_id = empInfo.company_id || '';

	let shouldDays = 0,
		actualDays = 0,
		restDays = 0;
	let lateCount = 0,
		lateMinutes = 0;
	let earlyCount = 0,
		earlyMinutes = 0;
	let absentCount = 0,
		absentMinutes = 0;
	let overtimeMinutes = 0,
		overtimeCompensatoryMinutes = 0,
		overtimePaidMinutes = 0;
	let leaveMinutes = 0,
		tripMinutes = 0,
		outingMinutes = 0,
		compensatoryMinutes = 0;
	let remedyCount = 0;
	let shouldMinutes = 0,
		actualMinutes = 0;
	let noPunchCount = 0;

	for (const day of rows) {
		const dayShould = day.should_attend_minutes || 0;
		const dayActual = day.actual_attend_minutes || 0;
		const isOvertimeOnly = day.attendance_status === 6;
		// const isOvertimeOnly = day.attendance_status === 6 && !day.shift_id;

		if (isOvertimeOnly) {
			restDays++;
		} else {
			if (dayShould > 0) {
				shouldDays++;
				shouldMinutes += dayShould;
			} else {
				restDays++;
			}
			actualMinutes += dayActual;
		}

		if (day.late_minutes > 0) {
			lateCount++;
			lateMinutes += day.late_minutes;
		}
		if (day.early_minutes > 0) {
			earlyCount++;
			earlyMinutes += day.early_minutes;
		}
		if (day.absent_minutes > 0) {
			absentCount++;
			absentMinutes += day.absent_minutes;
		}
		if (day.remedy_flag) remedyCount++;
		overtimeMinutes += day.overtime_minutes || 0;
		overtimeCompensatoryMinutes += day.overtime_compensatory_minutes || 0;
		overtimePaidMinutes += day.overtime_paid_minutes || 0;
		leaveMinutes += day.leave_minutes || 0;
		tripMinutes += day.trip_minutes || 0;
		outingMinutes += day.outing_minutes || 0;
		compensatoryMinutes += day.compensatory_minutes || 0;

		if (day.segments && Array.isArray(day.segments)) {
			const hasMissing = day.segments.some(seg => seg.missing_in || seg.missing_out);
			if (hasMissing) noPunchCount++;
		}
	}

	// 逻辑：用员工累计的实际出勤分钟数，除以每天的标准工时（通常是480分钟或考勤组配置的时间），得出等效的出勤天数
	let standardMinutesForDay = 480;
	if (groupInfo && groupInfo.standard_work_minutes) {
		standardMinutesForDay = groupInfo.standard_work_minutes;
	} else if (params.standard_work_minutes) {
		standardMinutesForDay = params.standard_work_minutes;
	}

	// 防止除以0
	if (actualMinutes > 0 && standardMinutesForDay > 0) {
		actualDays = Math.round((actualMinutes / standardMinutesForDay) * 100) / 100;
	} else {
		actualDays = 0;
	}

	// --- 核心：根据实际日历推导理论应出勤天数 ---
	let actualCalendarDays = 0;
	let contractShouldDays = 0;

	if (calendarDetails && calendarDetails.length > 0) {
		let baseWorkDays = 0; // 自然周一到周五天数
		let saturdayCount = 0; // 自然周六天数
		let holidayCount = 0; // 法定节假日总数
		let makeUpWorkDays = 0; // 调休补班总数

		for (const day of calendarDetails) {
			// 1. 统计实际执行的工作日（日历中标记为1或4的）
			if (day.date_type === 1 || day.date_type === 4) {
				actualCalendarDays++;
			}

			// 2. 统计法定节假日和调休（作为增减项）
			if (day.date_type === 3) {
				holidayCount++;
			} else if (day.date_type === 4) {
				makeUpWorkDays++;
			}

			// 3. 统计自然星期几分布（不管那天是不是节假日，先按星期几算出来）
			// 注意：这里不要用 else，要把每一天都按星期几归类
			if (day.dayOfWeek >= 1 && day.dayOfWeek <= 5) {
				baseWorkDays++;
			} else if (day.dayOfWeek === 6) {
				saturdayCount++;
			}
		}

		// 4. 根据基础天数，推导不同制度下的应出勤
		if (contractRestType === 'SINGLE_OFF') {
			// 单休：自然工作日 + 自然周六 - 法定 + 调休
			contractShouldDays = baseWorkDays + saturdayCount - holidayCount + makeUpWorkDays;
		} else if (contractRestType === 'ALTERNATE') {
			// 大小周：自然工作日 + (自然周六/2) - 法定 + 调休
			contractShouldDays = baseWorkDays + (saturdayCount / 2) - holidayCount + makeUpWorkDays;
		} else if (contractRestType === 'NO_OFF') {
			// 无休：当月总天数 - 法定
			contractShouldDays = calendarDetails.length - holidayCount;
		} else {
			// 双休：自然工作日 - 法定 + 调休
			contractShouldDays = baseWorkDays - holidayCount + makeUpWorkDays;
		}

		// 处理成 .5 结尾（如 22.5 天）
		contractShouldDays = Math.round(contractShouldDays * 10) / 10;

		// 打个日志方便排查
		console.log(
			`[推导日历] 员工:${empId} 制度:${contractRestType} 日历代码:${calendarCode} 实际天数:${actualCalendarDays} 合同天数:${contractShouldDays} (基础工作日:${baseWorkDays} 基础周六:${saturdayCount} 法定:${holidayCount} 调休:${makeUpWorkDays})`
		);
	} else {
		// 兜底
		console.log(`[无日历] 员工:${empId} 没有找到日历数据，直接取日考勤累加: ${shouldDays}`);
		actualCalendarDays = shouldDays;
		contractShouldDays = shouldDays;
	}

	// 计薪天数/小时
	let payDays = 0,
		payHours = 0;

	let standardMinutes = 480;
	if (groupInfo && groupInfo.standard_work_minutes) {
		standardMinutes = groupInfo.standard_work_minutes;
	} else {
		standardMinutes = params.standard_work_minutes || 8 * 60;
	}

	if (salaryType === 2) {
		payDays = standardMinutes > 0 ? Math.round((actualMinutes / standardMinutes) * 100) / 100 : 0;
	} else if (salaryType === 3) {
		payHours = Math.round((actualMinutes / 60) * 100) / 100;
	}


	// 差异计算
	let diffDays = 0;
	let signStatus = 2;

	// 最终应出勤用累加值兜底
	const finalShouldDays = shouldDays > 0 ? shouldDays : actualCalendarDays;

	if (salaryType === 1 && contractShouldDays > 0) {
		// 差异 = 合同要求出勤 - 实际部门排班出勤
		diffDays = Math.round((contractShouldDays - finalShouldDays) * 10) / 10;
		if (diffDays > 0) signStatus = 0; // 欠公司
		// if (diffDays < 0) signStatus = 0; // 公司欠员工（看你们业务需不需要标记状态）
	}

	// 全勤判定
	const fullAttendance = (
		lateCount === 0 && earlyCount === 0 && absentCount === 0 &&
		leaveMinutes === 0 && compensatoryMinutes === 0 && remedyCount === 0 &&
		finalShouldDays > 0 && actualDays >= finalShouldDays
	);

	return {
		employee_id: empId,
		employee_name: employeeName,
		card: card,
		company_id: company_id,
		attendance_ym: attendance_ym,
		period_start: periodRange.startStr,
		period_end: periodRange.endStr,
		salary_type: salaryType,
		salary: salary,
		pay_days: payDays,
		pay_hours: payHours,
		should_days: finalShouldDays,
		actual_days: actualDays,
		rest_days: restDays,
		should_minutes: shouldMinutes,
		actual_minutes: actualMinutes,
		standard_minutes: standardMinutes,
		late_count: lateCount,
		late_minutes: lateMinutes,
		early_count: earlyCount,
		early_minutes: earlyMinutes,
		absent_count: absentCount,
		no_punch_count: noPunchCount,
		absent_minutes: absentMinutes,
		overtime_minutes: overtimeMinutes,
		overtime_compensatory_minutes: overtimeCompensatoryMinutes,
		overtime_paid_minutes: overtimePaidMinutes,
		leave_minutes: leaveMinutes,
		trip_minutes: tripMinutes,
		outing_minutes: outingMinutes,
		compensatory_minutes: compensatoryMinutes,
		remedy_count: remedyCount,
		full_attendance: fullAttendance,
		contract_days: contractShouldDays,
		diff_days: diffDays,
		sign_status: signStatus,
		exempted: false,
		exemption_reason: '',
		update_id: 'system',
		update_date: Date.now()
	};
}

// ==================== 加载考勤组与日历详细映射 ====================
async function loadGroupAndCalendarMap(util, empGroupMap, startDateStr, endDateStr) {
	const {
		vk,
		_
	} = util;
	const groupIds = [...new Set(Object.values(empGroupMap))].filter(Boolean);

	// 返回容器
	const groupCalendarMap = {};
	const calendarDetailsMap = {};
	const groupMap = {}; // ★ 新增：用于存储考勤组的完整信息（包含标准工时）

	if (groupIds.length === 0) return {
		groupCalendarMap,
		calendarDetailsMap,
		groupMap
	};

	const groupRes = await vk.baseDao.select({
		dbName: 'hrm-attendance-group',
		whereJson: {
			_id: _.in(groupIds)
		},
		pageSize: -1
	});

	const calendarCodes = [];
	for (const g of groupRes.rows) {
		// ★ 缓存考勤组信息
		groupMap[g._id] = g;

		const calCode = g.calendar_code;
		if (calCode) {
			groupCalendarMap[g._id] = calCode;
			calendarCodes.push(calCode);
		}
	}

	if (calendarCodes.length > 0) {
		const uniqueCalCodes = [...new Set(calendarCodes)];

		const calRes = await vk.myfn.selectAll(util, 'hrm-attendance-calendar', {
			calendar_code: _.in(uniqueCalCodes),
			calendar_date: _.gte(startDateStr).and(_.lte(endDateStr))
		}, {
			pageSize: 1000
		});

		for (const row of calRes.rows) {
			if (!calendarDetailsMap[row.calendar_code]) {
				calendarDetailsMap[row.calendar_code] = [];
			}
			calendarDetailsMap[row.calendar_code].push({
				date: row.calendar_date,
				date_type: row.date_type,
				dayOfWeek: new Date(row.calendar_date).getDay()
			});
		}
	}

	// console.log("groupMap:",groupMap)

	return {
		groupCalendarMap,
		calendarDetailsMap,
		groupMap
	};
}

// ==================== 构建豁免月汇总记录 ====================
function buildExemptedRecord({
	empId,
	empInfo,
	salaryInfo,
	attendance_ym,
	periodRange,
	exemptionReason
}) {
	return {
		employee_id: empId,
		employee_name: empInfo.employee_name || '',
		card: empInfo.card || '',
		company_id: empInfo.company_id || '',
		attendance_ym: attendance_ym,
		period_start: periodRange.startStr,
		period_end: periodRange.endStr,
		salary_type: salaryInfo.salary_type || empInfo.salary_type || 1,
		salary: salaryInfo.total_salary || empInfo.salary || 0,
		pay_days: 0,
		pay_hours: 0,
		should_days: 0,
		actual_days: 0,
		rest_days: getDaysBetween(periodRange.startStr, periodRange.endStr),
		should_minutes: 0,
		actual_minutes: 0,
		standard_minutes: 0,
		late_count: 0,
		late_minutes: 0,
		early_count: 0,
		early_minutes: 0,
		absent_count: 0,
		absent_minutes: 0,
		no_punch_count: 0,
		overtime_minutes: 0,
		leave_minutes: 0,
		trip_minutes: 0,
		outing_minutes: 0,
		compensatory_minutes: 0,
		remedy_count: 0,
		full_attendance: true,
		contract_days: 0,
		diff_days: 0,
		sign_status: 2,
		exempted: true,
		exemption_reason: exemptionReason,
		update_id: 'system',
		update_date: Date.now()
	};
}

// ==================== 预加载员工信息 ====================
async function loadEmployeeInfoMap(util, employees) {
	const {
		vk,
		_
	} = util;
	const map = {};
	const empRes = await vk.baseDao.select({
		dbName: 'hrm-employees',
		whereJson: {
			employee_id: _.in(employees)
		},
		fieldJson: {
			employee_id: true,
			card: true,
			company_id: true,
			employee_name: true,
			department_id: true,
			salary_type: true,
			salary: true
		},
		pageSize: -1
	});
	for (const e of empRes.rows) map[e.employee_id] = e;
	return map;
}

// ==================== 预加载定薪信息 ====================
async function loadSalaryMap(util, employees, empInfoMap) {
	const {
		vk,
		_
	} = util;
	const map = {};
	if (employees.length === 0) return map;

	const empCardMap = {};
	const cards = [];
	for (const empId of employees) {
		const empInfo = empInfoMap[empId] || {};
		const card = empInfo.card || '';
		empCardMap[empId] = card;
		if (card) cards.push(card);
	}
	if (cards.length === 0) return map;

	const salaryRes = await vk.myfn.selectAll(util, 'hrm-salary-employees', {
		card: _.in(cards)
	}, {
		sortArr: [{
			name: 'update_date',
			type: 'desc'
		}],
		fieldJson: {
			card: true,
			salary_type: true,
			total_salary: true,
			rest_type: true
		}
	});

	const cardSalaryMap = {};
	for (const s of salaryRes.rows) {
		if (!cardSalaryMap[s.card]) cardSalaryMap[s.card] = s;
	}

	for (const empId of employees) {
		const card = empCardMap[empId];
		if (card && cardSalaryMap[card]) {
			map[empId] = cardSalaryMap[card];
		}
	}
	return map;
}

// ==================== 预加载已有月汇总 ====================
async function loadExistMonthlyMap(util, employees, attendance_ym) {
	const {
		vk,
		_
	} = util;
	const map = {};
	const res = await vk.myfn.selectAll(util, 'hrm-attendance-monthly', {
		employee_id: _.in(employees),
		attendance_ym
	}, {
		fieldJson: {
			_id: true,
			employee_id: true,
			sign_status: true
		}
	});

	for (const r of res.rows) map[r.employee_id] = r;
	return map;
}

// ==================== 预加载豁免规则 ====================
async function buildExemptionMapForMonthly(util, employees, startDateStr, endDateStr) {
	const {
		vk,
		_
	} = util;
	const map = {};
	if (employees.length === 0) return map;

	const exempRes = await vk.baseDao.select({
		dbName: 'hrm-attendance-exemption',
		whereJson: {
			status: true,
			start_date: _.lte(endDateStr),
			$or: [{
				end_date: _.exists(false)
			}, {
				end_date: ''
			}, {
				end_date: _.gte(startDateStr)
			}]
		},
		pageSize: -1
	});
	const rules = exempRes.rows || [];
	if (rules.length === 0) return map;

	const empRes = await vk.baseDao.select({
		dbName: 'hrm-employees',
		whereJson: {
			employee_id: _.in(employees)
		},
		fieldJson: {
			employee_id: true,
			department_id: true
		},
		pageSize: -1
	});
	const empDeptMap = {};
	for (const e of empRes.rows) empDeptMap[e.employee_id] = e.department_id || '';

	const empRules = rules.filter(r => r.exemption_type === 1);
	const deptRules = rules.filter(r => r.exemption_type === 2);

	for (const empId of employees) {
		const matched = [];
		for (const r of empRules) {
			if (Array.isArray(r.employee_ids) && r.employee_ids.includes(empId)) matched.push(r);
		}
		const deptId = empDeptMap[empId];
		if (deptId) {
			for (const r of deptRules) {
				if (Array.isArray(r.department_ids) && r.department_ids.includes(deptId)) matched.push(r);
			}
		}
		if (matched.length > 0) map[empId] = matched;
	}
	return map;
}

// ==================== 批量新增/更新 ====================
async function batchAdd(util, addList) {
	const {
		vk
	} = util;
	for (let i = 0; i < addList.length; i += 500) {
		await vk.baseDao.adds({
			dbName: 'hrm-attendance-monthly',
			dataJson: addList.slice(i, i + 500)
		});
	}
}
async function batchUpdate(util, updateList) {
	const {
		vk
	} = util;
	for (let i = 0; i < updateList.length; i += 100) {
		const batch = updateList.slice(i, i + 100);
		await Promise.all(batch.map(item => vk.baseDao.updateById({
			dbName: 'hrm-attendance-monthly',
			id: item._id,
			dataJson: item.record
		})));
	}
}

// ==================== 月度周期 ====================
function getMonthlyPeriodRange(year, month, params) {
	if (params.monthly_period_type === 2) {
		const startDay = params.period_start_day || 26;
		let startDate, endDate;
		if (startDay > 1) {
			startDate = new Date(year, month - 1, startDay);
			endDate = new Date(year, month, startDay - 1);
		} else {
			startDate = new Date(year, month - 1, 1);
			endDate = new Date(year, month, 0);
		}
		return formatRange(startDate, endDate);
	} else {
		const startDate = new Date(year, month - 1, 1);
		const endDate = new Date(year, month, 0);
		return formatRange(startDate, endDate);
	}
}

function formatRange(startDate, endDate) {
	const fmt = (d) => {
		const yy = d.getFullYear();
		const mm = String(d.getMonth() + 1).padStart(2, '0');
		const dd = String(d.getDate()).padStart(2, '0');
		return `${yy}-${mm}-${dd}`;
	};
	return {
		startStr: fmt(startDate),
		endStr: fmt(endDate)
	};
}

function getDaysBetween(startStr, endStr) {
	const start = new Date(startStr + 'T00:00:00');
	const end = new Date(endStr + 'T00:00:00');
	return Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
}