// ==============================================================================
// 云函数：admin/hrm/attendance/sys/calcDailyAttendance
// 功能：日考勤计算核心引擎
// 说明：根据员工的排班、打卡记录、请假/出差/调休/加班单等数据，按天计算出每位员工的出勤状态。
// 支持两套模式：
// 1. 常规模式（按排班打卡，比对上下班时间）
// 2. 固定天数模式（综合工时，无排班，只看最晚-最早打卡时间扣除休息时段）
// ==============================================================================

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

		// 前端传入参数：employee_ids 员工列表（空则全员），start_date/end_date 日期范围
		const {
			employee_ids = [], start_date, end_date
		} = data;

		// ========== 1. 日期范围生成 ==========
		// 支持按区间查，或者默认计算昨天。返回格式：['2026-07-01', '2026-07-02']
		const dates = buildDateList(vk, start_date, end_date);
		if (dates.length === 0) return {
			code: -1,
			msg: '日期范围为空'
		};

		// ========== 2. 员工列表加载 ==========
		// 如果前端指定了员工，就用指定的；否则去员工表把 status=1（在职）的员工全查出来，过滤掉没有在考勤组里设定的员工和部门
		const employees = await loadEmployees(util, employee_ids);
		if (employees.length === 0) return {
			code: -1,
			msg: '没有需要计算的员工'
		};

		console.log(`[启动] 计算范围：员工数=${employees.length}，日期数=${dates.length}`);

		// ========== 3. 考勤参数加载 ==========
		// 读取全局参数：如迟到阈值（分钟）、旷工阈值（分钟）、打卡窗口等
		const paramsRes = await vk.callFunction({
			url: 'admin/hrm/attendance/pub/getParams',
			data: {}
		});
		const params = paramsRes.code === 0 ? paramsRes.rows : {};

		// ========== 4. 预加载核心数据 ==========
		// 为了提升性能，避免在嵌套循环里频繁查库，先在循环外把相关的表数据全部拉到内存里。
		// 预加载：请假、出差、调休、补卡、加班、排班、打卡记录、外出
		const preload = await preloadByDay(util, employees, dates);
		// 预加载：考勤组、班次、工作日历、打卡/异常判定规则
		const cache = await preloadGroupAndShift(util, preload);
		// 预加载：员工基础信息（如身份证号、部门ID等，用于特殊逻辑）
		const empInfoMap = await loadEmployeeInfoMap(util, employees);
		// 预加载：考勤豁免人员名单（哪些人这段期间不用算考勤）
		const exemptionMap = await buildExemptionMap(util, employees, dates[0], dates[dates.length - 1]);
		// 预加载：已经生成且已封存的日考勤记录（封存的不允许重算）
		const existDailyMap = await loadExistDailyMap(util, employees, dates);

		// ========== 5. 清理旧数据 ==========
		// 二次生成时，先删掉这段时间内、未封存的旧记录，防止数据重复或错乱
		const delCount = await clearUnsealedRecords(util, employees, dates);
		console.log(`[清理旧数据] 已删除未封存记录数: ${delCount}`);

		// return;

		// ========== 6. 逐员工逐天计算 ==========
		// 统计对象：记录算成功多少、跳过多少、异常多少
		const stats = {
			total: 0,
			success: 0,
			skipped: {
				no_data: 0, // 没有排班也没有特殊记录（如周末），跳过
				error: 0,
				exempted: 0, // 命中豁免规则，跳过
				sealed: 0 // 已经封存，跳过
			},
			errors: []
		};
		const addList = []; // 待批量写入的新记录		

		for (const empId of employees) {
			for (const dateStr of dates) {
				stats.total++;
				try {
					const result = calcOneDay(
						empId, dateStr, util, params,
						exemptionMap, empInfoMap, preload, cache, existDailyMap
					);
					if (result.status === 'success') {
						stats.success++;
						addList.push(result.record);
					} else if (stats.skipped[result.status] !== undefined) {
						stats.skipped[result.status]++;
					} else {
						stats.skipped.error++;
					}
				} catch (e) {
					stats.skipped.error++;
					stats.errors.push({
						empId,
						dateStr,
						error: e.message
					});
					console.error(`[异常] 计算失败 ${empId} ${dateStr}:`, e.message);
				}
			}
		}

		console.log(`[结果] 成功计算: ${stats.success} 条；跳过: ${stats.total - stats.success} 条`);
		if (stats.errors.length > 0) {
			console.log('[错误详情]', stats.errors);
		}

		// ========== 7. 批量写入数据库 ==========
		// 一次性写入几千条数据会影响性能，这里按 500 条为一组分批插入
		if (addList.length > 0) await batchAdd(util, addList);

		return {
			code: 0,
			msg: `成功计算${stats.success}条记录，跳过${stats.total - stats.success}条（豁免${stats.skipped.exempted}，已封存${stats.skipped.sealed}）`,
			total: stats.total,
			stats
		};
	}
};

// ==============================================================================
// ★ 核心大脑：单日计算逻辑 (calcOneDay) —— 终极统合版
// ==============================================================================
function calcOneDay(employeeId, dateStr, util, params, exemptionMap, empInfoMap, preload, cache, existDailyMap) {
	const {
		vk
	} = util;
	const empInfo = empInfoMap[employeeId] || {};
	const card = empInfo.card || '';
	const employeeName = empInfo.employee_name || '';
	const company_id = empInfo.company_id || '';
	const dayStartTs = new Date(dateStr + 'T00:00:00').getTime();
	const dayEndTs = new Date(dateStr + 'T23:59:59.999').getTime();

	// 1. 预加载数据取出
	const leaveRows = preload.leaveMap[`${employeeId}_${dateStr}`] || [];
	const tripRows = preload.tripMap[`${employeeId}_${dateStr}`] || [];
	const compRows = preload.compMap[`${employeeId}_${dateStr}`] || [];
	const remedyRows = preload.remedyMap[`${employeeId}_${dateStr}`] || [];
	const overtimeRows = preload.overtimeMap[`${employeeId}_${dateStr}`] || [];
	const schedule = preload.scheduleMap[`${employeeId}_${dateStr}`];
	const clockRows = preload.clockMap[`${employeeId}_${dateStr}`] || [];
	const outingRows = preload.outingMap[`${employeeId}_${dateStr}`] || [];

	const abnormalRule = cache.abnormalRule ? cache.abnormalRule : {
		single_punch_rule: 1,
		late_early_coexist_rule: 1,
		out_office_cancel_absence: true,
		out_office_cancel_late: false,
		out_office_cancel_early: false,
		overtime_cancel_early: false
	};

	if (existDailyMap[`${employeeId}_${dateStr}`]?.sealed === true) return {
		status: 'sealed'
	};

	let shift = null,
		segments = [],
		punchRule = null,
		attendanceGroupId = '',
		attendanceGroupName = '',
		groupRes = null;

	// 2. 找班次：不管有没有排班，只要找到了考勤组，就必定能拿到班次
	if (schedule && schedule.attendance_group_id) {
		attendanceGroupId = schedule.attendance_group_id;
		groupRes = cache.groupMap[attendanceGroupId];
	} else {
		// 无排班，根据员工或部门去找所属的考勤组
		const empDeptId = empInfo.department_id;
		let matchByEmployee = null; // 优先：直接在额外员工里找到的
		let matchByDept = null; // 兜底：在部门里找到的

		for (const g of Object.values(cache.groupMap)) {
			// 1. 如果这个考勤组的“额外员工”包含了他，优先级最高
			if (g.employee_ids && g.employee_ids.includes(employeeId)) {
				matchByEmployee = g;
				break; // 找到专属的立刻退出，不用看部门了
			}
			// 2. 如果部门匹配了，先存下来作为备选，继续找有没有他的专属考勤组
			if (!matchByDept && g.department_ids && empDeptId && g.department_ids.includes(empDeptId)) {
				matchByDept = g;
			}
		}

		// 优先使用“额外员工”命中的考勤组，其次才用部门命中的
		groupRes = matchByEmployee || matchByDept;
	}

	// 提取班次和打卡规则
	if (groupRes) {
		attendanceGroupId = groupRes._id;
		attendanceGroupName = groupRes.group_name || '';
		if (groupRes.shift_id) {
			shift = cache.shiftMap[groupRes.shift_id];
			if (shift && shift.status) segments = shift.segments || [];
			else shift = null;
		}
		if (groupRes.punch_rule_id) {
			punchRule = cache.punchRuleMap[groupRes.punch_rule_id];
			if (punchRule && !punchRule.status) punchRule = null;
		}
	}

	if (!punchRule) punchRule = cache.overtimeRule;

	const configSnapshot = {
		schedule: schedule ? {
			_id: schedule._id,
			attendance_group_id: schedule.attendance_group_id
		} : null,
		group: groupRes ? {
			_id: groupRes._id,
			group_name: groupRes.group_name
		} : null,
		shift: shift ? {
			_id: shift._id,
			shift_name: shift.shift_name
		} : null
	};

	if (checkExemptionInMemory(employeeId, dateStr, attendanceGroupId, exemptionMap).exempted) return {
		status: 'exempted'
	};

	// 3. 解析各类单据分钟数
	const outingRecords = outingRows.map(r => ({
		outing_title: r.form_data?.outing_title || '',
		outing_type: r.form_data?.outing_type || '',
		start_time: r.form_data?.start_time || '',
		end_time: r.form_data?.end_time || '',
		total_minutes: parseFloat(r.form_data?.total_minutes) || 0,
		outing_reason: r.form_data?.outing_reason || '',
		remark: r.form_data?.remarks || ''
	}));
	const outingRanges = outingRecords.filter(r => r.start_time && r.end_time).map(r => ({
		start: toMinutes(r.start_time),
		end: toMinutes(r.end_time)
	}));
	const outingMinutes = outingRecords.reduce((sum, r) => sum + (r.total_minutes || 0), 0);

	const leaveMinutes = leaveRows.reduce((sum, r) => sum + (r.total_minutes || 0), 0);
	const tripMinutes = tripRows.reduce((sum, r) => sum + (r.total_minutes || 0), 0);
	const compMinutes = compRows.reduce((sum, r) => sum + (r.total_minutes || 0), 0);

	let overtimeCompensatoryMinutes = 0,
		applyTotalMinutes = 0,
		overtimePaidMinutes = 0;
	for (const r of overtimeRows) {
		if (r.overtime_type === 'compensatory') overtimeCompensatoryMinutes += r.total_minutes || 0;
		else if (r.overtime_type === 'paid') overtimePaidMinutes += r.total_minutes || 0;
		applyTotalMinutes += r.apply_total_minutes || 0;
	}
	const overtimeMinutesFromRecord = overtimeCompensatoryMinutes + overtimePaidMinutes;

	// ★ 新增：当天有加班单汇入记录时，迟到/早退直接取汇入记录里的值。
	// hrm-attendance-overtimerecord 的 late_minutes / early_minutes 是 importApplication 汇入时
	// 按加班申请单的时段算好落库的；日报不再按班次重算，避免出现"迟到里混进早退"的错位。
	const overtimeLateEarly = resolveOvertimeLateEarly(overtimeRows);

	const leaveRecords = leaveRows.map(r => ({
		leave_type: r.leave_type,
		leave_name: r.leave_name,
		total_minutes: r.total_minutes,
		reason: r.reason || '',
		leave_date: r.leave_date
	}));
	const tripRecords = tripRows.map(r => ({
		trip_location: r.trip_location,
		start_time: r.start_time,
		end_time: r.end_time,
		total_minutes: r.total_minutes,
		trip_type: r.trip_type || 'domestic',
		reason: r.reason || ''
	}));
	const compRecords = compRows.map(r => ({
		total_minutes: r.total_minutes,
		reason: r.reason || '',
		items: r.items || []
	}));
	const overtimeRecords = overtimeRows.map(r => ({
		overtime_date: r.overtime_date,
		apply_total_minutes: r.apply_total_minutes,
		total_minutes: r.total_minutes,
		overtime_type: r.overtime_type,
		morning_range: r.morning_range || null,
		afternoon_range: r.afternoon_range || null,
		late_minutes: r.late_minutes || 0,
		early_minutes: r.early_minutes || 0
	}));

	let remedyList = remedyRows.map(r => r.form_data).filter(fd => fd && fd.miss_time && (fd.miss_type === 'clock_in' ||
		fd.miss_type === 'clock_out')).map(fd => ({
		miss_type: fd.miss_type,
		miss_time: fd.miss_time,
		miss_reason: fd.miss_reason || '',
		used: false
	}));

	const {
		inBefore,
		inAfter,
		outBefore,
		outAfter
	} = getPunchWindow(punchRule);

	// 如果考勤组配置了标准工时，优先提取出来
	const groupStandardMinutes = groupRes?.standard_work_minutes || 0;
	const shouldAttendMinutes = calcShouldAttendMinutes(segments, shift, groupStandardMinutes);

	// 获取当天的日期类型 (查日历)
	let dateType = 1;
	if (attendanceGroupId) {
		const group = cache.groupMap[attendanceGroupId];
		if (group && group.calendar_code) {
			const cacheKey = `${group.calendar_code}_${dateStr}`;
			if (cache.calendarMap[cacheKey] !== undefined) {
				dateType = cache.calendarMap[cacheKey];
			}
		}
	}

	// =========================================================
	// ★ 拦截：当天无任何打卡记录
	// =========================================================
	if (clockRows.length === 0) {
		// 如果日历是周末(2)或法定节假日(3)，直接跳过不记考勤
		if (dateType === 2 || dateType === 3) {
			return {
				status: 'no_data'
			};
		}

		// 工作日(1或4)：如果有假勤，以假勤为准
		if (leaveMinutes > 0 || tripMinutes > 0 || compMinutes > 0) {
			let status = leaveMinutes > 0 ? 2 : (tripMinutes > 0 ? 3 : 4);
			const record = buildRecord({
				employeeId,
				employeeName,
				card,
				company_id,
				dayStartTs,
				attendanceGroupId,
				attendanceGroupName,
				shift,
				segments: [],
				shouldAttendMinutes: shouldAttendMinutes || 480,
				actualAttendMinutes: 0,
				lateMinutes: 0,
				earlyMinutes: 0,
				absentMinutes: 0,
				restMinutes: 0,
				overtimeMinutes: overtimeMinutesFromRecord,
				overtimeCompensatoryMinutes,
				overtimePaidMinutes,
				leaveMinutes,
				tripMinutes,
				compMinutes,
				outingMinutes,
				leaveRecords,
				tripRecords,
				compRecords,
				outingRecords,
				overtimeRecords,
				remedyRecords: [],
				remedyFlag: false,
				attendanceStatus: status,
				configSnapshot
			});
			return {
				status: 'success',
				record
			};
		}

		// 既没打卡，也没假勤 -> 记旷工(因分点上班灵活多变，记旷工时间为0，便于在月考勤时可以用加班时间来补)		
		const standardMinutes = shouldAttendMinutes || groupStandardMinutes || 480;
		const record = buildRecord({
			employeeId,
			employeeName,
			card,
			company_id,
			dayStartTs,
			attendanceGroupId,
			attendanceGroupName,
			shift,
			segments: [],
			shouldAttendMinutes: standardMinutes,
			actualAttendMinutes: 0,
			lateMinutes: 0,
			earlyMinutes: 0,
			absentMinutes: 0,
			restMinutes: 0,
			overtimeMinutes: 0,
			overtimeCompensatoryMinutes: 0,
			overtimePaidMinutes: 0,
			leaveMinutes: 0,
			tripMinutes: 0,
			compMinutes: 0,
			outingMinutes: 0,
			leaveRecords: [],
			tripRecords: [],
			compRecords: [],
			outingRecords: [],
			overtimeRecords: [],
			remedyRecords: [],
			remedyFlag: false,
			attendanceStatus: 5,
			configSnapshot
		});
		return {
			status: 'success',
			record
		};
	}

	// =========================================================
	// ★ 有打卡记录，统一走算法
	// =========================================================

	// 如果这一天有请假/出差/调休，优先走假勤，不看打卡（避免双重计算）
	if (leaveMinutes > 0 || tripMinutes > 0 || compMinutes > 0) {
		let status = leaveMinutes > 0 ? 2 : (tripMinutes > 0 ? 3 : 4);
		const actualAttendMinutes = calcActualAttendMinutes({
			shouldAttendMinutes,
			punchWorkMinutes: 0,
			tripMinutes,
			outingMinutes,
			compMinutes,
			leaveMinutes,
			absentMinutes: 0
		});

		const record = buildRecord({
			employeeId,
			employeeName,
			card,
			company_id,
			dayStartTs,
			attendanceGroupId,
			attendanceGroupName,
			shift,
			segments: [],
			shouldAttendMinutes,
			actualAttendMinutes,
			lateMinutes: overtimeLateEarly ? overtimeLateEarly.late : 0,
			earlyMinutes: overtimeLateEarly ? overtimeLateEarly.early : 0,
			lateEarlySource: overtimeLateEarly ? 'overtime' : 'punch',
			absentMinutes: 0,
			restMinutes: 0,
			overtimeMinutes: overtimeMinutesFromRecord,
			overtimeCompensatoryMinutes,
			overtimePaidMinutes,
			leaveMinutes,
			tripMinutes,
			compMinutes,
			outingMinutes,
			leaveRecords,
			tripRecords,
			compRecords,
			outingRecords,
			overtimeRecords,
			remedyRecords: [],
			remedyFlag: false,
			attendanceStatus: status,
			configSnapshot
		});
		return {
			status: 'success',
			record
		};
	}

	// 判断走哪种打卡算法：
	// 1. 如果是固定天数班次(shift_type === 3) -> 算净时长（扣早中晚餐）
	// 2. 如果是常规班次但没排班 -> 用 shift.segments 匹配
	// 3. 如果是常规班次且有排班 -> 用排班 segments 匹配

	let matchResult;
	let actualWorkMinutes = 0;
	let restMinutes = 0;

	if (shift && shift.shift_type === 3) {
		// 【算法 A】：固定天数班次（综合工时）
		let grossMinutes = 0;
		clockRows.sort((a, b) => a.clockintime - b.clockintime);
		const inMin = toMinutes(extractHHmmFromTimestamp(clockRows[0].clockintime));
		const outMin = toMinutes(extractHHmmFromTimestamp(clockRows[clockRows.length - 1].clockintime));
		grossMinutes = Math.max(0, outMin - inMin);

		if (shift.rest_segments && Array.isArray(shift.rest_segments)) {
			for (const rest of shift.rest_segments) {
				if (!rest.start_time || !rest.end_time) continue;
				const overlapStart = Math.max(inMin, toMinutes(rest.start_time)),
					overlapEnd = Math.min(outMin, toMinutes(rest.end_time));
				if (overlapEnd > overlapStart) restMinutes += (overlapEnd - overlapStart);
			}
		}
		actualWorkMinutes = Math.max(0, grossMinutes - restMinutes);

		// 伪造一个 matchResult 结构，方便后续统一处理状态
		matchResult = {
			segmentResults: [{
				segment_name: '打卡记录',
				start_time: '',
				end_time: '',
				clock_in: extractHHmmFromTimestamp(clockRows[0].clockintime),
				clock_out: clockRows.length > 1 ? extractHHmmFromTimestamp(clockRows[clockRows.length - 1]
					.clockintime) : null,
				late_minutes: 0,
				early_minutes: 0,
				missing_in: false,
				missing_out: false,
				punch_records: clockRows.map(r => ({
					clock_time: extractHHmmFromTimestamp(r.clockintime),
					type: r.type || '公司卡',
					position: r.position || ''
				}))
			}],
			totalLate: 0,
			totalEarly: 0,
			hasMissing: false,
			allMissing: false
		};
	} else {
		// 【算法 B】：常规/弹性班次（多段匹配）
		// 如果没有排班，就用考勤组绑定的班次 segments；如果有排班，就用排班对应的班次
		matchResult = matchSegments(clockRows, segments, remedyList, outingRanges, inBefore, inAfter, outBefore,
			outAfter, params);
	}

	console.log("matchResult:", matchResult)

	// =========================================================
	// ★ 统一收尾：状态判定
	// =========================================================
	let totalLate = matchResult.totalLate;
	let totalEarly = matchResult.totalEarly;
	let lateEarlySource = 'punch'; // punch=按班次打卡计算，overtime=取自加班单汇入记录

	// ★ 新增：当天存在加班单汇入记录时，迟到/早退以汇入记录为准（不再按班次重算）
	if (overtimeLateEarly) {
		totalLate = overtimeLateEarly.late;
		totalEarly = overtimeLateEarly.early;
		lateEarlySource = 'overtime';
		// 明细段同步：迟到挂到首段、早退挂到末段，保证 segments 合计与 late/early 一致
		applyLateEarlyToSegments(matchResult.segmentResults, totalLate, totalEarly);
	}

	let absentMinutes = 0;
	let attendanceStatus = 1;
	let otMinutes = 0;

	console.log('totalLate:', totalLate, 'totalEarly:', totalEarly, 'source:', lateEarlySource);
	// 迟到早退共存规则
	if (totalLate > 0 && totalEarly > 0) {
		switch (abnormalRule.late_early_coexist_rule) {
			case 1:
				break;
			case 2:
				if (totalLate >= totalEarly) totalEarly = 0;
				else totalLate = 0;
				break;
			case 3:
				totalEarly = 0;
				break;
			case 4:
				totalLate = 0;
				break;
		}
	}

	// 出差、外出、加班抵消规则
	if (abnormalRule.out_office_cancel_late && (tripMinutes > 0 || outingMinutes > 0)) {
		totalLate = 0;
	}
	if (abnormalRule.out_office_cancel_early && (tripMinutes > 0 || outingMinutes > 0)) {
		totalEarly = 0;
	}
	if (abnormalRule.overtime_cancel_early && overtimeMinutesFromRecord > 0) {
		totalEarly = 0;
	}

	let realMissingCount = matchResult.segmentResults.filter(s => s.missing_in || s.missing_out).length;
	const absentThreshold = params.absent_threshold_minutes || 30;
	const standardMinutes = groupRes?.standard_work_minutes || shouldAttendMinutes || 480;

	// 只要当天是休息日或节假日，且有打卡记录，就认为是休息日加班
	const isRestDayOvertime = (dateType === 2 || dateType === 3) && clockRows.length > 0;

	if (shift?.shift_type === 3) {
		// ★ 修改点：固定天数班次的判定逻辑
		if (isRestDayOvertime) {
			// 【场景A：休息日/节假日打卡】
			// 此时应出勤为0，打卡的总时长全算加班
			absentMinutes = 0;
			otMinutes = actualWorkMinutes; // 打卡的总时长全算加班
			attendanceStatus = 6; // 状态：加班
		} else {
			// 【场景B：工作日】
			if (actualWorkMinutes < standardMinutes) {
				absentMinutes = standardMinutes - actualWorkMinutes;
				attendanceStatus = 0; // 工时不够算异常
				console.log(888888888, actualWorkMinutes, standardMinutes)
			} else if (actualWorkMinutes > standardMinutes) {
				// 工时超出了，超出的部分算加班
				otMinutes = actualWorkMinutes - standardMinutes;
				attendanceStatus = 1; // 状态改为加班			
			} else {
				attendanceStatus = 1; // 刚好够，正常
			}
		}

	} else {
		// 常规班次逻辑保持不变
		if (matchResult.allMissing && leaveMinutes === 0 && tripMinutes === 0 && compMinutes === 0 && outingMinutes ===
			0) {
			absentMinutes = standardMinutes;
			attendanceStatus = 5;
		} else if (totalLate >= absentThreshold || totalEarly >= absentThreshold) {
			absentMinutes = Math.max(totalLate, totalEarly);
			attendanceStatus = 5;
		} else if (realMissingCount > 0) {
			attendanceStatus = 0;
		} else if (overtimeMinutesFromRecord > 0) {
			attendanceStatus = 6;
		} else {
			attendanceStatus = 1;
		}
	}

	
	// 最终计算(常规班次计算工时)	
	let punchWorkMinutes = actualWorkMinutes;
	if (shift?.shift_type !== 3) {
		punchWorkMinutes = 0;
		for (const seg of matchResult.segmentResults) {
			if (seg.clock_in && seg.clock_out) punchWorkMinutes += toMinutes(seg.clock_out) - toMinutes(seg.clock_in);
		}
	}
	
	console.log("punchWorkMinutes:", punchWorkMinutes);

	// ★ 新增修改：如果是休息日加班，迟到早退全部清零
	if (isRestDayOvertime) {
		totalLate = 0;
		totalEarly = 0;
		// 同时把时段明细里的迟到早退也清零，防止前端详情页看到异常数据
		if (matchResult.segmentResults) {
			matchResult.segmentResults.forEach(seg => {
				seg.late_minutes = 0;
				seg.early_minutes = 0;
			});
		}
	}

	let finalShouldAttend = 0,
		finalPunchWork = 0;

	if (isRestDayOvertime) {
		// 【场景：休息日/节假日加班】
		if (shift?.shift_type === 3) {
			// 固定工时休息日加班：应出勤 0，实际出勤 = 打卡时长
			finalShouldAttend = 0;
			finalPunchWork = actualWorkMinutes;
		} else {
			// 常规班次休息日加班：应出勤 = 申请时长（如果没申请单，应出勤为0，全算加班）
			finalShouldAttend = applyTotalMinutes > 0 ? applyTotalMinutes : 0;
			finalPunchWork = applyTotalMinutes > 0 ? overtimeMinutesFromRecord : punchWorkMinutes;
		}
	} else {
		// 【场景：工作日】
		if (shift?.shift_type === 3) {
			// 异常工时算0，因为实际打卡时间已有计算
			finalShouldAttend = standardMinutes;
			finalPunchWork = actualWorkMinutes;
			absentMinutes = 0;
		} else {
			finalShouldAttend = standardMinutes;
			finalPunchWork = punchWorkMinutes;
		}

	}



	const actualAttendMinutes = calcActualAttendMinutes({
		shouldAttendMinutes: finalShouldAttend,
		punchWorkMinutes: finalPunchWork,
		tripMinutes,
		outingMinutes,
		compMinutes,
		leaveMinutes,
		absentMinutes
	});

	console.log(888888888, actualWorkMinutes, standardMinutes, finalShouldAttend, finalPunchWork, actualAttendMinutes)

	const usedRemedyRecords = remedyList.filter(r => r.used).map(r => ({
		miss_type: r.miss_type,
		miss_time: r.miss_time,
		miss_reason: r.miss_reason
	}));

	// ★ 修改点：写入 record 时，把算出来的超时加班（otMinutes）加上审批的加班（overtimeMinutesFromRecord）
	const record = buildRecord({
		employeeId,
		employeeName,
		card,
		company_id,
		dayStartTs,
		attendanceGroupId,
		attendanceGroupName,
		shift,
		segments: matchResult.segmentResults,
		shouldAttendMinutes: finalShouldAttend,
		actualAttendMinutes,
		lateMinutes: totalLate,
		earlyMinutes: totalEarly,
		lateEarlySource,
		absentMinutes,
		restMinutes: restMinutes,
		overtimeMinutes: otMinutes + overtimeMinutesFromRecord, // ★ 核心修正：包含了固定工时超时的部分
		overtimeCompensatoryMinutes,
		overtimePaidMinutes,
		leaveMinutes,
		tripMinutes,
		compMinutes,
		outingMinutes,
		leaveRecords,
		tripRecords,
		compRecords,
		outingRecords,
		overtimeRecords,
		remedyRecords: usedRemedyRecords,
		remedyFlag: usedRemedyRecords.length > 0,
		attendanceStatus,
		configSnapshot
	});
	return {
		status: 'success',
		record
	};
}

// ==============================================================================
// 匹配时段（核心打卡匹配算法）
// ==============================================================================
function matchSegments(clockRows, segments, remedyList, outingRanges, inBefore, inAfter, outBefore, outAfter, params) {
	const segmentResults = [];
	const usedPunchIndexes = new Set(); // 防止同一张打卡记录被多个时段重复使用

	for (const seg of segments) {
		const segStartMin = toMinutes(seg.start_time);
		const segEndMin = toMinutes(seg.end_time);
		let inPunch = null,
			outPunch = null;
		let bestInDiff = Infinity,
			bestOutDiff = Infinity;
		let bestInIdx = -1,
			bestOutIdx = -1;

		// 1. 在打卡记录里找最符合该时段的【签到】和【签退】
		for (let i = 0; i < clockRows.length; i++) {
			if (usedPunchIndexes.has(i)) continue;
			const hhmm = extractHHmmFromTimestamp(clockRows[i].clockintime);
			const pMin = toMinutes(hhmm);

			// 签到：在允许的时间窗口内，找最接近上班时间的
			if (pMin >= segStartMin - inBefore && pMin <= segStartMin + inAfter) {
				const diff = Math.abs(pMin - segStartMin);
				if (diff < bestInDiff) {
					bestInDiff = diff;
					bestInIdx = i;
					inPunch = hhmm;
				}
			}
			// 签退：在允许的时间窗口内，找最接近下班时间的
			if (pMin >= segEndMin - outBefore && pMin <= segEndMin + outAfter) {
				const diff = Math.abs(pMin - segEndMin);
				if (diff < bestOutDiff) {
					bestOutDiff = diff;
					bestOutIdx = i;
					outPunch = hhmm;
				}
			}
		}

		// 2. 如果找不到签到卡，用补卡记录来补
		if (!inPunch) {
			for (const rem of remedyList) {
				if (rem.used || rem.miss_type !== 'clock_in') continue;
				const remMin = toMinutes(rem.miss_time);
				if (remMin >= segStartMin - inBefore && remMin <= segStartMin + inAfter) {
					inPunch = rem.miss_time;
					rem.used = true;
					break;
				}
			}
		}
		// 找不到签退卡，用补卡记录来补
		if (!outPunch) {
			for (const rem of remedyList) {
				if (rem.used || rem.miss_type !== 'clock_out') continue;
				const remMin = toMinutes(rem.miss_time);
				if (remMin >= segEndMin - outBefore && remMin <= segEndMin + outAfter) {
					outPunch = rem.miss_time;
					rem.used = true;
					break;
				}
			}
		}

		// 3. 如果还是找不到，看看能不能用外出单来补
		if (!inPunch) {
			const outingIn = outingRanges.find(r => r.start <= segStartMin + inAfter && r.end >= segStartMin -
				inBefore);
			if (outingIn) inPunch = minutesToHHmm(Math.max(outingIn.start, segStartMin - inBefore));
		}
		if (!outPunch) {
			const outingOut = outingRanges.find(r => r.start <= segEndMin + outAfter && r.end >= segEndMin - outBefore);
			if (outingOut) outPunch = minutesToHHmm(Math.min(outingOut.end, segEndMin + outAfter));
		}

		if (bestInIdx !== -1) usedPunchIndexes.add(bestInIdx);
		if (bestOutIdx !== -1) usedPunchIndexes.add(bestOutIdx);

		// 4. 计算这个时段的迟到、早退分钟数
		let segLate = 0,
			segEarly = 0;
		if (inPunch) {
			const lateDiff = toMinutes(inPunch) - segStartMin;
			if (lateDiff > (params.late_threshold_minutes || 0)) segLate = lateDiff;
		}
		if (outPunch) {
			const earlyDiff = segEndMin - toMinutes(outPunch);
			if (earlyDiff > (params.early_threshold_minutes || 0)) segEarly = earlyDiff;
		}

		segmentResults.push({
			segment_name: seg.name,
			start_time: seg.start_time,
			end_time: seg.end_time,
			clock_in: inPunch,
			clock_out: outPunch,
			late_minutes: segLate,
			early_minutes: segEarly,
			missing_in: !inPunch,
			missing_out: !outPunch
		});
	}

	const totalLate = segmentResults.reduce((sum, s) => sum + s.late_minutes, 0);
	const totalEarly = segmentResults.reduce((sum, s) => sum + s.early_minutes, 0);
	const hasMissing = segmentResults.some(s => s.missing_in || s.missing_out);
	const allMissing = segmentResults.length > 0 && segmentResults.every(s => s.missing_in && s.missing_out);

	return {
		segmentResults,
		totalLate,
		totalEarly,
		hasMissing,
		allMissing
	};
}

// ==============================================================================
// ★ 加班单汇入记录的迟到/早退取值
// 汇入（importApplication）时已按加班申请单的时段算好 late_minutes / early_minutes 并落库，
// 这里直接取用，不再拿班次时间去重算。
// 返回值：{ late, early, count } 或 null（当天没有可用汇入记录时不覆盖打卡计算结果）
// ==============================================================================
function resolveOvertimeLateEarly(overtimeRows) {
	if (!Array.isArray(overtimeRows) || overtimeRows.length === 0) return null;

	// 只认已汇入成功的记录（import_status: 1=成功，2=失败不参与）
	const validRows = overtimeRows.filter(r => r && (r.import_status === undefined || r.import_status === 1));
	if (validRows.length === 0) return null;

	// 老数据可能没有这两个字段，没有就不覆盖，保持按打卡计算的逻辑
	const hasField = validRows.some(r => typeof r.late_minutes === 'number' || typeof r.early_minutes === 'number');
	if (!hasField) return null;

	let late = 0,
		early = 0;
	for (const r of validRows) {
		late += Number(r.late_minutes) || 0;
		early += Number(r.early_minutes) || 0;
	}

	return {
		late: Math.max(0, Math.round(late)),
		early: Math.max(0, Math.round(early)),
		count: validRows.length
	};
}

// 把取到的迟到/早退回写到时段明细：迟到挂首段、早退挂末段，保证明细合计与合计字段一致
function applyLateEarlyToSegments(segmentResults, late, early) {
	if (!Array.isArray(segmentResults) || segmentResults.length === 0) return;

	for (const s of segmentResults) {
		s.late_minutes = 0;
		s.early_minutes = 0;
	}

	if (late > 0) {
		const firstSeg = segmentResults.find(s => s.clock_in) || segmentResults[0];
		if (firstSeg) firstSeg.late_minutes = late;
	}
	if (early > 0) {
		const lastSeg = [...segmentResults].reverse().find(s => s.clock_out) || segmentResults[segmentResults.length -
			1];
		if (lastSeg) lastSeg.early_minutes = early;
	}
}

// ==================== 日期工具 ====================

// 根据前端传来的起止日期，生成一段连续的日期字符串数组
function buildDateList(vk, start_date, end_date) {
	const dates = [];
	if (start_date && end_date) {
		const start = new Date(start_date);
		const end = new Date(end_date);
		for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
			dates.push(vk.pubfn.timeFormat(d, 'yyyy-MM-dd'));
		}
	} else {
		const yesterday = new Date();
		yesterday.setDate(yesterday.getDate() - 1);
		dates.push(vk.pubfn.timeFormat(yesterday, 'yyyy-MM-dd'));
	}
	return dates;
}

// ==================== 员工列表 ====================
async function loadEmployees(util, employee_ids) {
	const {
		vk,
		_
	} = util;

	// 1. 获取所有启用的考勤组（为了拿到部门和额外员工）
	const groupRes = await vk.baseDao.select({
		dbName: 'hrm-attendance-group',
		whereJson: {
			status: true
		},
		fieldJson: {
			department_ids: true,
			employee_ids: true
		},
		pageSize: -1
	});

	// 2. 收集考勤组里绑定的所有部门和额外员工
	const groupDepts = new Set();
	const groupEmps = new Set();
	for (const g of groupRes.rows) {
		if (Array.isArray(g.department_ids)) {
			g.department_ids.forEach(id => groupDepts.add(id));
		}
		if (Array.isArray(g.employee_ids)) {
			g.employee_ids.forEach(id => groupEmps.add(id));
		}
	}

	// 3. 如果前端指定了员工，需要校验他是否真的在考勤组的覆盖范围内
	if (employee_ids.length > 0) {
		// 查这些员工的信息（主要为了拿他们的 department_id）
		const empRes = await vk.baseDao.select({
			dbName: 'hrm-employees',
			whereJson: {
				employee_id: _.in(employee_ids)
			},
			fieldJson: {
				employee_id: true,
				department_id: true
			},
			pageSize: -1
		});

		const validEmployees = [];
		for (const emp of empRes.rows) {
			// 只要他直接绑在考勤组，或者他所在的部门绑在考勤组，都算合法员工
			if (groupEmps.has(emp.employee_id) || (emp.department_id && groupDepts.has(emp.department_id))) {
				validEmployees.push(emp.employee_id);
			}
		}
		return validEmployees;
	}

	// 4. 如果前端没指定员工（全员生成），直接去员工表把 【在职 + 在考勤组内】 的人查出来
	let whereJson = {
		status: 1
	}; // 必须在职

	// 如果考勤组既没有绑部门，也没有绑员工，那说明没配置好，直接返回空
	if (groupDepts.size === 0 && groupEmps.size === 0) {
		return [];
	}

	// 组合条件：在职 且 (部门在考勤组里 OR 工号在考勤组里)
	whereJson.$or = [{
			department_id: _.in([...groupDepts])
		},
		{
			employee_id: _.in([...groupEmps])
		}
	];

	const empRes = await vk.baseDao.select({
		dbName: 'hrm-employees',
		whereJson,
		fieldJson: {
			employee_id: true
		},
		pageSize: -1
	});

	return empRes.rows.map(e => e.employee_id);
}

// ==================== 预加载核心数据 ====================

// 按天分片并发预加载各类单据
// 设计意图：如果一次性查 30 天 x 100 人的数据，数据库压力很大。这里按天分片，一次查 10 天并发执行，查完后在内存中按 key 合并。
async function preloadByDay(util, employees, dates) {
	const {
		vk
	} = util;
	const BATCH_SIZE = 10;
	const allResults = [];

	for (let i = 0; i < dates.length; i += BATCH_SIZE) {
		const batchDates = dates.slice(i, i + BATCH_SIZE);
		const tasks = batchDates.map(date => {
			return vk.callFunction({
				url: 'admin/hrm/attendance/pub/preloadOneDay', // 负责具体某天数据查询的子函数
				data: {
					date,
					employee_ids: employees
				}
			}).then(res => res.code === 0 ? res.data : {
				date,
				error: res.msg
			});
		});
		const batchResults = await Promise.all(tasks);
		allResults.push(...batchResults);
	}

	// 结果合并容器
	const preload = {
		leaveMap: {}, // 请假记录映射
		tripMap: {}, // 出差记录映射
		compMap: {}, // 调休记录映射
		remedyMap: {}, // 补卡记录映射
		overtimeMap: {}, // 加班记录映射
		scheduleMap: {}, // 排班记录映射
		clockMap: {}, // 打卡记录映射
		outingMap: {} // 外出记录映射
	};

	for (const dayData of allResults) {
		if (!dayData || dayData.error) {
			console.warn(`[预加载失败] 日期 ${dayData?.date || '未知'}: ${dayData?.error || '空数据'}`);
			continue;
		}
		const {
			date,
			leaveRows,
			tripRows,
			compRows,
			remedyRows,
			overtimeRows,
			scheduleRows,
			clockRows,
			outingRows
		} = dayData;

		// 把查到的行数据，按 `${员工ID}_${日期}` 的格式存入 Map，后续 O(1) 查找
		mergeEmpDateRows(vk, preload.leaveMap, leaveRows, date, 'leave_date');
		mergeTripRows(vk, preload.tripMap, tripRows, date);
		mergeEmpDateRows(vk, preload.compMap, compRows, date, 'compensatory_date');
		mergeEmpDateRows(vk, preload.remedyMap, remedyRows, date);
		mergeEmpDateRows(vk, preload.overtimeMap, overtimeRows, date, 'overtime_date');
		mergeScheduleRows(preload.scheduleMap, scheduleRows, date);
		mergeEmpDateRows(vk, preload.clockMap, clockRows, date, 'clockintime');
		mergeEmpDateRows(vk, preload.outingMap, outingRows, date);
	}
	return preload;
}

// 合并带时间戳的单据到 Map
function mergeEmpDateRows(vk, map, rows, date, timestampKey) {
	for (const row of rows) {
		let dateStr = date;
		// 如果查询结果里有时间戳字段，需要转成 YYYY-MM-DD 格式
		if (timestampKey) dateStr = vk.pubfn.timeFormat(new Date(row[timestampKey]), 'yyyy-MM-dd');
		const empId = row.employee_id || row.applicant_id;
		const key = `${empId}_${dateStr}`;
		if (!map[key]) map[key] = [];
		map[key].push(row);
	}
}

// 合并出差数据（出差单据本身就带日期区间，这里按单据归属的日期合并）
function mergeTripRows(vk, map, rows, date) {
	for (const row of rows) {
		const empId = row.employee_id;
		const key = `${empId}_${date}`;
		if (!map[key]) map[key] = [];
		map[key].push(row);
	}
}

// 合并排班数据（一个员工一天只有一条排班）
function mergeScheduleRows(map, rows, date) {
	for (const row of rows) {
		map[`${row.employee_id}_${date}`] = row;
	}
}

// ==================== 预加载规则与配置 ====================

// 加载考勤组、班次、工作日历、打卡/异常判定规则
async function preloadGroupAndShift(util, preload) {
	const {
		vk,
		_
	} = util;

	// 1. 找出全局启用的异常判定规则
	const abnormalruleRes = await
	vk.baseDao.selects({
		dbName: 'hrm-attendance-abnormalrule',
		whereJson: {
			status: true
		},
		limit: 1
	});

	const abnormalRule = abnormalruleRes.rows.length > 0 ? abnormalruleRes.rows[0] : null;

	// 2. 收集本次计算涉及到的考勤组ID（通过排班表里关联的组）
	const groupIds = [...new Set(Object.values(preload.scheduleMap).map(s => s.attendance_group_id).filter(
		Boolean))];
	let specialGroupIds = [];

	// 3. 特殊逻辑：如果这段时间完全没有排班，把所有的考勤组全查出来，因为没有排班就按班次来排班
	if (groupIds.length === 0) {
		const sgRes = await vk.baseDao.selects({
			dbName: 'hrm-attendance-group',
			whereJson: {
				status: true
			}
		});
		specialGroupIds = sgRes.rows.map(g => g._id);
	}

	const allGroupIds = [...new Set([...groupIds, ...specialGroupIds])];

	if (allGroupIds.length === 0) {
		return {
			groupMap: {},
			shiftMap: {},
			ruleMap: {},
			abnormalRule
		};
	}

	// 4. 查出所有涉及的考勤组详细信息
	const groupRes = await vk.baseDao.select({
		dbName: 'hrm-attendance-group',
		whereJson: {
			_id: _.in(allGroupIds)
		},
		pageSize: -1
	});
	const groupMap = {};
	for (const g of groupRes.rows) groupMap[g._id] = g;

	// 5. 收集需要查的班次ID和打卡规则ID
	const shiftIds = [...new Set(groupRes.rows.map(g => g.shift_id).filter(Boolean))];
	const ruleIds = [...new Set(groupRes.rows.map(g => g.punch_rule_id).filter(Boolean))];

	//工作日历
	const calendarIds = [...new Set(groupRes.rows.map(g => g.calendar_code).filter(Boolean))];

	// 6. 批量查出班次、打卡规则及工作日历
	const [shiftRes, ruleRes, calendarRes] = await Promise.all([
		shiftIds.length > 0 ? vk.baseDao.select({
			dbName: 'hrm-attendance-shift',
			whereJson: {
				_id: _.in(shiftIds)
			},
			pageSize: -1
		}) : {
			rows: []
		},
		ruleIds.length > 0 ? vk.baseDao.select({
			dbName: 'hrm-attendance-punchrule',
			whereJson: {
				_id: _.in(ruleIds)
			},
			pageSize: -1
		}) : {
			rows: []
		},
		calendarIds.length > 0 ? vk.baseDao.select({
			dbName: 'hrm-attendance-calendar',
			whereJson: {
				calendar_code: _.in(calendarIds)
			},
			pageSize: -1
		}) : {
			rows: []
		}
	]);

	const shiftMap = {};
	for (const s of shiftRes.rows) shiftMap[s._id] = s;
	const punchRuleMap = {};
	for (const r of ruleRes.rows) punchRuleMap[r._id] = r;

	const calendarMap = {};
	for (const r of calendarRes.rows) calendarMap[`${r.calendar_code}_${r.calendar_date}`] = r.date_type;

	return {
		groupMap,
		shiftMap,
		punchRuleMap,
		calendarMap,
		abnormalRule
	};
}

// 加载员工基础信息（如卡号、公司ID、部门ID，为特殊逻辑准备）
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
			department_id: true
		},
		pageSize: -1
	});
	for (const e of empRes.rows) map[e.employee_id] = e;
	return map;
}

// ==================== 预加载豁免规则 ====================

// 支持按“员工”、“部门”、“考勤组”三个维度设定谁不用算考勤（例如产假、外派学习等）
async function buildExemptionMap(util, employees, startDateStr, endDateStr) {
	const {
		vk,
		_
	} = util;
	const map = {};

	// 1. 查启用且在日期范围内的豁免规则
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

	// 2. 查员工部门映射，为部门豁免做准备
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

	// 按豁免类型归类
	const empRules = rules.filter(r => r.exemption_type === 1);
	const deptRules = rules.filter(r => r.exemption_type === 2);
	const groupRules = rules.filter(r => r.exemption_type === 3);

	// 3. 为每个员工匹配他命中的豁免规则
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
		if (groupRules.length > 0) {
			for (const r of groupRules) matched.push(r);
		}
		if (matched.length > 0) map[empId] = matched;
	}
	return map;
}

// ==================== 预加载已有日考勤 ====================

// 查出这段时间内哪些日考勤已经封存了（封存等于财务已结算，绝不允许改）
async function loadExistDailyMap(util, employees, dates) {
	const {
		vk,
		db,
		_
	} = util;
	const startTs = new Date(dates[0] + 'T00:00:00').getTime();
	const endTs = new Date(dates[dates.length - 1] + 'T23:59:59.999').getTime();

	const res = await vk.myfn.selectAll(util, 'hrm-attendance-daily', {
		employee_id: _.in(employees),
		attendance_date: db.command.gte(startTs).and(db.command.lte(endTs))
	}, {
		fieldJson: {
			_id: true,
			employee_id: true,
			attendance_date: true,
			sealed: true
		}
	});

	const map = {};
	for (const r of res.rows) {
		const dateStr = vk.pubfn.timeFormat(new Date(r.attendance_date), 'yyyy-MM-dd');
		map[`${r.employee_id}_${dateStr}`] = r;
	}
	return map;
}

// ==================== 清理旧数据 ====================

// 清理未封存的旧记录，保证二次生成时数据不会重复堆积
async function clearUnsealedRecords(util, employees, dates) {
	const {
		vk,
		db,
		_
	} = util;
	const startTs = new Date(dates[0] + 'T00:00:00').getTime();
	const endTs = new Date(dates[dates.length - 1] + 'T23:59:59.999').getTime();

	return await vk.baseDao.del({
		dbName: 'hrm-attendance-daily',
		whereJson: {
			employee_id: db.command.in(employees),
			attendance_date: db.command.gte(startTs).and(db.command.lte(endTs)),
			sealed: _.neq(true) // 不等于 true（即只要不是封存的，就删）
		}
	});
}

// ==================== 批量新增 ====================

// 防止一次写入过多导致云函数超时
async function batchAdd(util, addList) {
	const {
		vk
	} = util;
	const BATCH_SIZE = 500;
	for (let i = 0; i < addList.length; i += BATCH_SIZE) {
		await vk.baseDao.adds({
			dbName: 'hrm-attendance-daily',
			dataJson: addList.slice(i, i + BATCH_SIZE)
		});
	}
}

// ==================== 构建入库数据 ====================

// 统一格式化要存入 hrm-attendance-daily 表的数据结构
function buildRecord(data) {
	return {
		employee_id: data.employeeId,
		employee_name: data.employeeName,
		card: data.card,
		company_id: data.company_id,
		attendance_date: data.dayStartTs,
		attendance_group_id: data.attendanceGroupId,
		attendance_group_name: data.attendanceGroupName,
		shift_id: data.shift ? data.shift._id : null,
		shift_name: data.shift ? data.shift.shift_name : '',
		segments: data.segments,
		should_attend_minutes: data.shouldAttendMinutes,
		actual_attend_minutes: data.actualAttendMinutes,
		late_minutes: data.lateMinutes,
		early_minutes: data.earlyMinutes,
		late_early_source: data.lateEarlySource || 'punch', // punch=按班次打卡计算；overtime=取自加班单汇入记录
		absent_minutes: data.absentMinutes,
		overtime_minutes: data.overtimeMinutes,
		rest_minutes: data.restMinutes,
		overtime_compensatory_minutes: data.overtimeCompensatoryMinutes || 0,
		apply_total_minutes: data.applyTotalMinutes || 0, // 申请单上的总时长
		overtime_paid_minutes: data.overtimePaidMinutes || 0,
		leave_minutes: data.leaveMinutes,
		trip_minutes: data.tripMinutes,
		compensatory_minutes: data.compMinutes,
		outing_minutes: data.outingMinutes,
		leave_records: data.leaveRecords,
		trip_records: data.tripRecords,
		compensatory_records: data.compRecords,
		outing_records: data.outingRecords,
		overtime_records: data.overtimeRecords,
		remedy_records: data.remedyRecords,
		remedy_flag: data.remedyFlag,
		attendance_status: data.attendanceStatus,
		sealed: false,
		config_snapshot: data.configSnapshot,
		update_id: 'system',
		update_date: Date.now()
	};
}

// ==================== 内存判断豁免人员 ====================
function checkExemptionInMemory(employeeId, dateStr, attendanceGroupId, exemptionMap) {
	const rules = exemptionMap[employeeId];
	if (!rules || rules.length === 0) return {
		exempted: false
	};
	for (const rule of rules) {
		const endDate = rule.end_date || '9999-12-31';
		if (dateStr < rule.start_date || dateStr > endDate) continue;
		if (rule.exemption_type === 1 && Array.isArray(rule.employee_ids) && rule.employee_ids.includes(employeeId))
			return {
				exempted: true,
				reason: rule.reason || '员工豁免'
			};
		if (rule.exemption_type === 2) return {
			exempted: true,
			reason: rule.reason || '部门豁免'
		};
		if (rule.exemption_type === 3 && attendanceGroupId && Array.isArray(rule.attendance_group_ids) && rule
			.attendance_group_ids.includes(attendanceGroupId)) return {
			exempted: true,
			reason: rule.reason || '考勤组豁免'
		};
	}
	return {
		exempted: false
	};
}

// ==================== 通用工具函数 ====================
function extractHHmmFromTimestamp(timestamp) {
	if (!timestamp) return null;
	const date = new Date(timestamp);
	return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function toMinutes(hhmm) {
	if (!hhmm) return 0;
	const [h, m] = hhmm.split(':').map(Number);
	return h * 60 + m;
}

function minutesToHHmm(minutes) {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

//出差时间，开始取最大，结束取最小，因已有总时数，所以不用
// function calcOverlapMinutes(start1, end1, start2, end2) {
// 	const s = Math.max(start1, start2);
// 	const e = Math.min(end1, end2);
// 	if (s >= e) return 0;
// 	return Math.round((e - s) / (1000 * 60));
// }

function getPunchWindow(punchRule) {
	if (punchRule) {
		return {
			inBefore: punchRule.sign_in_before_minutes ?? 60,
			inAfter: punchRule.sign_in_after_minutes ?? 30,
			outBefore: punchRule.sign_out_before_minutes ?? 30,
			outAfter: punchRule.sign_out_after_minutes ?? 120
		};
	}
	return {
		inBefore: 60,
		inAfter: 30,
		outBefore: 30,
		outAfter: 120
	};
}

function calcShouldAttendMinutes(segments, shift, groupStandardMinutes = 0) {
	let total = 0;

	// 1. 如果是固定天数/综合工时班次（shift_type === 3）
	if (shift && shift.shift_type === 3) {
		// 用考勤组的每日标准工时
		total = groupStandardMinutes || 480;
	} else {
		// 2. 常规班次，如果配了 segments（具体上下班时间），直接累加时长
		if (Array.isArray(segments) && segments.length > 0) {
			for (const seg of segments) {
				if (seg.start_time && seg.end_time) {
					total += toMinutes(seg.end_time) - toMinutes(seg.start_time);
				}
			}
		} else {
			// 3. 兜底：如果是常规班次，但没配 segments，就用考勤组的，再没有就默认 480
			total = groupStandardMinutes || 480;
		}
	}

	return total;
}


/**
 * 
shouldAttendMinutes：应出勤总时长（比如标准班次要求 8 小时，这里就是 480 分钟）。
punchWorkMinutes：打卡产生的毛工作时长（从签到到签退的时间，可能包含加班或摸鱼）,实际出勤时数。
tripMinutes：出差时长（视同出勤）。
outingMinutes：外出时长（视同出勤）。
compMinutes：调休时长（用假期抵扣了工作时间，视同出勤）。
leaveMinutes：请假时长（不计入出勤）。
absentMinutes：旷工/缺勤时长（不计入出勤）。
**/
function calcActualAttendMinutes({
	shouldAttendMinutes,
	punchWorkMinutes,
	tripMinutes,
	outingMinutes,
	compMinutes,
	leaveMinutes,
	absentMinutes
}) {
	// 如果是休息日加班，标准应出勤是 0，但实际打卡了
	if (shouldAttendMinutes === 0 && (punchWorkMinutes > 0 || tripMinutes > 0 || outingMinutes > 0)) {
		return punchWorkMinutes + tripMinutes + outingMinutes;
	}

	if (!shouldAttendMinutes || shouldAttendMinutes <= 0) return 0;

	const absenceTotal = leaveMinutes + compMinutes + absentMinutes;
	if (absenceTotal >= shouldAttendMinutes) return 0;

	const deemed = tripMinutes + outingMinutes + compMinutes;
	return Math.min(shouldAttendMinutes, deemed + punchWorkMinutes);
}