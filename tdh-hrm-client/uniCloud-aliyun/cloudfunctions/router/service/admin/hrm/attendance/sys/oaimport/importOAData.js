module.exports = {
	main: async (event) => {
		let { data = {}, userInfo, util } = event;
		let { vk, db } = util;
		let { _id, uid } = data;
		if (!_id) return { code: -1, msg: '缺少申请ID' };

		const dbName = 'bpmn-application-form';
		let app = await vk.baseDao.findById({ dbName, id: _id });
		if (!app) return { code: -1, msg: '申请不存在' };

		// 只有 未汇入(0) 或 汇入失败(2) 才能操作
		if (app.status !== 'approved' || (app.import_status !== 0 && app.import_status !== 2)) {
			return { code: -1, msg: '当前状态不允许汇入' };
		}

		const configRes = await vk.baseDao.selects({
			dbName: 'hrm-attendance-importconfig',
			whereJson: {},
			limit: 1,
			fieldJson: { import_codes: true }
		});
		let allowedCodes = configRes.rows[0]?.import_codes || [];
		if (!allowedCodes.includes(app.form_type_code)) {
			return { code: -1, msg: '该表单类型未配置允许汇入' };
		}

		try {
			// ★ 1. 在汇入前，先清除旧数据并回滚额度（防止重复汇入导致额度翻倍）
			await clearOldRecords(util, app, uid);

			// ★ 2. 执行业务汇入
			switch (app.form_type_code) {
				case 'OVERTIME_APPLICATION':
					await handleOvertime(app, util, uid);
					break;
				case 'LEAVE_APPLICATION':
					await handleLeave(app, util, uid);
					break;
				case 'BUSINESS_TRIP_APPLICATION':
					await handleTrip(app, util, uid);
					break;
				case 'COMPENSATORY_APPLICATION':
					await handleCompensatory(app, util, uid);
					break;
				default:
					throw new Error('未定义的业务处理');
			}

			// 3. 更新汇入状态为成功
			await vk.baseDao.updateById({
				dbName,
				id: _id,
				dataJson: {
					import_status: 1,
					import_time: Date.now(),
					import_operator: uid,
					import_msg: '汇入成功',
					update_id: uid,
					update_date: Date.now()
				}
			});
			return { code: 0, msg: '汇入成功' };
		} catch (e) {
			// 4. 汇入失败，更新状态
			await vk.baseDao.updateById({
				dbName,
				id: _id,
				dataJson: {
					import_status: 2,
					import_msg: e.message,
					update_id: uid,
					update_date: Date.now()
				}
			});
			return { code: -1, msg: e.message };
		}
	}
};

// ==================== 清除旧数据并回滚额度 ====================
async function clearOldRecords(util, app, uid) {
	const { vk, db } = util;
	const refId = app._id;

	switch (app.form_type_code) {
		case 'OVERTIME_APPLICATION':
			const oldOvertimes = await vk.myfn.selectAll(util, 'hrm-attendance-overtimerecord', { oa_instance_id: refId });
			if (oldOvertimes.rows.length > 0) {
				// 如果是调休加班，把加进额度的时长扣回来
				if (app.form_data.overtime_type === 'compensatory') {
					const empCompMap = {};
					for (const rec of oldOvertimes.rows) {
						const compMins = Math.floor((rec.total_minutes || 0) * (rec.overtime_ratio || 1.0));
						if (!empCompMap[rec.employee_id]) empCompMap[rec.employee_id] = 0;
						empCompMap[rec.employee_id] += compMins;
					}
					
					const compRule = await getCompRule(util);
					const ratio = compRule.overtime_to_comp_ratio || 1.0;

					for (const [empId, totalCompMinutes] of Object.entries(empCompMap)) {
						if (totalCompMinutes > 0) {
							const addMinutes = Math.floor(totalCompMinutes * ratio);
							await deductCompLeaveBalance(util, empId, addMinutes, refId, app.company_id, uid);
						}
					}
				}
				await vk.baseDao.del({ dbName: 'hrm-attendance-overtimerecord', whereJson: { oa_instance_id: refId } });
			}
			break;

		case 'LEAVE_APPLICATION':
			const oldLeaves = await vk.myfn.selectAll(util, 'hrm-attendance-leaverecord', { oa_instance_id: refId });
			if (oldLeaves.rows.length > 0) {
				const leaveTypeMap = {};
				for (const rec of oldLeaves.rows) {
					if (!leaveTypeMap[rec.leave_type]) leaveTypeMap[rec.leave_type] = 0;
					leaveTypeMap[rec.leave_type] += (rec.total_minutes || 0);
				}
				for (const [leaveType, mins] of Object.entries(leaveTypeMap)) {
					await refundLeaveBalance(util, app.applicant_id, leaveType, mins, refId, app.company_id, uid);
				}
				await vk.baseDao.del({ dbName: 'hrm-attendance-leaverecord', whereJson: { oa_instance_id: refId } });
			}
			break;

		case 'BUSINESS_TRIP_APPLICATION':
			await vk.baseDao.del({ dbName: 'hrm-attendance-triprecord', whereJson: { oa_instance_id: refId } });
			break;

		case 'COMPENSATORY_APPLICATION':
			const oldComps = await vk.myfn.selectAll(util, 'hrm-attendance-compensatoryrecord', { oa_instance_id: refId });
			if (oldComps.rows.length > 0) {
				const totalMins = oldComps.rows.reduce((s, r) => s + (r.total_minutes || 0), 0);
				await refundLeaveBalance(util, app.applicant_id, 'compensatory', totalMins, refId, app.company_id, uid);
				await vk.baseDao.del({ dbName: 'hrm-attendance-compensatoryrecord', whereJson: { oa_instance_id: refId } });
			}
			break;
	}
}

// ==================== 回滚与退还额度 ====================
async function deductCompLeaveBalance(util, employeeId, minutes, refId, companyId, uid) {
	const { vk, db } = util;
	const year = new Date().getFullYear();
	const leaveTypeCode = 'compensatory';
	const nowTime = Date.now();

	const balanceRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-leavebalance',
		whereJson: { employee_id: employeeId, leave_type_id: leaveTypeCode, year },
		limit: 1
	});

	if (balanceRes.rows.length > 0) {
		const balance = balanceRes.rows[0];
		const oldTotal = balance.total_minutes || 0;
		const newTotal = Math.max(0, oldTotal - minutes);

		await vk.baseDao.updateById({
			dbName: 'hrm-attendance-leavebalance',
			id: balance._id,
			dataJson: { total_minutes: newTotal, update_id: uid, update_date: nowTime }
		});

		await vk.baseDao.add({
			dbName: 'hrm-attendance-leavebalancelog',
			dataJson: {
				employee_id: employeeId, company_id: companyId, leave_type_id: leaveTypeCode, year,
				change_type: 7, change_amount: -minutes,
				before_balance: oldTotal - (balance.used_minutes || 0),
				after_balance: newTotal - (balance.used_minutes || 0),
				ref_id: refId, ref_type: 'overtime_rollback',
				remark: '重新汇入加班单，回滚已加调休额度',
				update_id: uid, update_date: nowTime
			}
		});
	}
}

async function refundLeaveBalance(util, employeeId, leaveTypeCode, minutes, refId, companyId, uid) {
	const { vk, db } = util;
	const year = new Date().getFullYear();
	const nowTime = Date.now();

	const balanceRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-leavebalance',
		whereJson: { employee_id: employeeId, leave_type_id: leaveTypeCode, year },
		limit: 1
	});

	if (balanceRes.rows.length > 0) {
		const balance = balanceRes.rows[0];
		const oldUsed = balance.used_minutes || 0;
		const newUsed = Math.max(0, oldUsed - minutes);

		await vk.baseDao.updateById({
			dbName: 'hrm-attendance-leavebalance',
			id: balance._id,
			dataJson: { used_minutes: newUsed, update_id: uid, update_date: nowTime }
		});

		await vk.baseDao.add({
			dbName: 'hrm-attendance-leavebalancelog',
			dataJson: {
				employee_id: employeeId, company_id: companyId, leave_type_id: leaveTypeCode, year,
				change_type: 7, change_amount: minutes,
				before_balance: (balance.total_minutes || 0) - oldUsed,
				after_balance: (balance.total_minutes || 0) - newUsed,
				ref_id: refId, ref_type: 'leave_rollback',
				remark: '重新汇入审批单，退还已扣假期额度',
				update_id: uid, update_date: nowTime
			}
		});
	}
}

// ==================== 业务处理函数 ====================

async function handleCompensatory(app, util, uid) {
	const { vk, db } = util;
	const formData = app.form_data;
	const employeeId = app.applicant_id;

	if (!formData || !Array.isArray(formData.items) || formData.items.length === 0) throw new Error('调休明细不能为空');
	const compensatoryDate = formData.compensatory_date;
	if (!compensatoryDate) throw new Error('调休日期不能为空');

	const compensatoryDateTimestamp = new Date(compensatoryDate).getTime();
	const rule = await getCompRule(util);
	const unitMinutes = rule.min_unit_minutes || 60;

	let totalMinutes = 0;
	const items = [];

	for (const item of formData.items) {
		if (!item.overtime_id) throw new Error('请选择加班单');
		let deductMinutes = parseFloat(item.deduct_minutes);
		if (!deductMinutes || deductMinutes <= 0) throw new Error('调休时长必须大于0');
		deductMinutes = Math.ceil(deductMinutes / unitMinutes) * unitMinutes;
		totalMinutes += deductMinutes;
		items.push({
			overtime_id: item.overtime_id,
			overtime_title: item.overtime_title || '',
			deduct_minutes: deductMinutes
		});
	}

	if (totalMinutes <= 0) throw new Error('调休总时长无效');

	const year = new Date().getFullYear();
	const balanceRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-leavebalance',
		whereJson: { employee_id: employeeId, leave_type_id: 'compensatory', year },
		limit: 1
	});

	if (balanceRes.rows.length === 0) throw new Error('暂无调休假额度，请先通过加班申请积累调休');
	const balance = balanceRes.rows[0];
	const remaining = (balance.total_minutes || 0) - (balance.used_minutes || 0);
	if (remaining < totalMinutes) throw new Error(`调休假额度不足（剩余${formatMinutes(remaining)}，需要${formatMinutes(totalMinutes)}）`);

	const newUsed = (balance.used_minutes || 0) + totalMinutes;
	await vk.baseDao.updateById({
		dbName: 'hrm-attendance-leavebalance',
		id: balance._id,
		dataJson: { used_minutes: newUsed, update_id: uid, update_date: Date.now() }
	});

	await vk.baseDao.add({
		dbName: 'hrm-attendance-compensatoryrecord',
		dataJson: {
			employee_id: employeeId,
			company_id: app.company_id,
			oa_instance_id: app._id,
			compensatory_date: compensatoryDateTimestamp,
			total_minutes: totalMinutes,
			items: items,
			reason: formData.remarks || '',
			import_status: 1,
			update_id: uid,
			update_date: Date.now()
		}
	});
}

async function handleTrip(app, util, uid) {
	const { vk, db } = util;
	const formData = app.form_data;
	const employeeId = app.applicant_id;

	if (!formData || !Array.isArray(formData.items) || formData.items.length === 0) throw new Error('出差明细不能为空');
	const tripType = formData.business_trip_type || 'domestic';
	const records = [];

	for (const item of formData.items) {
		const location = item.trip_location;
		const startTimeStr = item.start_time;
		const endTimeStr = item.end_time;

		if (!location) throw new Error('出差地点不能为空');
		if (!startTimeStr || !endTimeStr) throw new Error('出差开始/结束时间不能为空');

		const startTs = new Date(startTimeStr).getTime();
		const endTs = new Date(endTimeStr).getTime();
		if (isNaN(startTs) || isNaN(endTs) || startTs >= endTs) throw new Error('出差时间无效');

		let current = new Date(startTs);
		while (current.getTime() < endTs) {
			const dayStart = new Date(current.getFullYear(), current.getMonth(), current.getDate()).getTime();
			const nextDayStart = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1).getTime();
			const dayEnd = Math.min(nextDayStart, endTs);
			const segStart = Math.max(dayStart, startTs);
			const segEnd = dayEnd;

			if (segStart < segEnd) {
				const minutes = Math.round((segEnd - segStart) / (1000 * 60));
				records.push({
					employee_id: employeeId,
					company_id: app.company_id,
					oa_instance_id: app._id,
					trip_location: location,
					start_time: segStart,
					end_time: segEnd,
					total_minutes: minutes,
					trip_type: tripType,
					reason: formData.remarks || '',
					import_status: 1,
					update_id: uid,
					update_date: Date.now()
				});
			}
			current = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
		}
	}

	if (records.length === 0) throw new Error('没有有效的出差时段');
	await vk.baseDao.adds({ dbName: 'hrm-attendance-triprecord', dataJson: records });
}

async function handleLeave(app, util, uid) {
	const { vk, db } = util;
	const formData = app.form_data;
	const employeeId = app.applicant_id;

	if (!formData || !Array.isArray(formData.items) || formData.items.length === 0) throw new Error('请假明细不能为空');
	const leaveTypeCode = formData.leave_type;
	if (!leaveTypeCode) throw new Error('请假类型不能为空');

	const leaveTypeRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-leave',
		whereJson: { leave_code: leaveTypeCode },
		limit: 1
	});
	const leaveTypeDef = leaveTypeRes.rows[0];
	if (!leaveTypeDef) throw new Error('假期类型不存在');

	const leaveTypeName = leaveTypeDef.leave_name || leaveTypeCode;
	const hasQuota = leaveTypeDef.has_quota;
	const minUnit = leaveTypeDef.min_unit || 3;

	let totalMinutes = 0;
	const records = [];

	for (const item of formData.items) {
		const leaveDateStr = item.leave_date;
		if (!leaveDateStr) continue;

		const leaveDateTimestamp = new Date(leaveDateStr).getTime();
		let dayMinutes = 0;
		if (item.morning_range && Array.isArray(item.morning_range) && item.morning_range.length === 2) {
			dayMinutes += calcMinutesBetween(item.morning_range[0], item.morning_range[1]);
		}
		if (item.afternoon_range && Array.isArray(item.afternoon_range) && item.afternoon_range.length === 2) {
			dayMinutes += calcMinutesBetween(item.afternoon_range[0], item.afternoon_range[1]);
		}
		if (dayMinutes <= 0) continue;

		dayMinutes = roundByMinUnit(dayMinutes, minUnit);
		totalMinutes += dayMinutes;

		records.push({
			employee_id: employeeId,
			company_id: app.company_id,
			oa_instance_id: app._id,
			leave_date: leaveDateTimestamp,
			leave_type: leaveTypeCode,
			leave_name: leaveTypeDef.leave_name,
			total_minutes: dayMinutes,
			morning_range: item.morning_range,
			afternoon_range: item.afternoon_range,
			reason: formData.remarks || '',
			import_status: 1,
			update_id: uid,
			update_date: Date.now()
		});
	}

	if (records.length === 0) throw new Error('没有有效的请假时段');
	if (totalMinutes <= 0) throw new Error('请假总时长为0');

	if (hasQuota) {
		await deductLeaveBalance(util, employeeId, leaveTypeCode, leaveTypeName, totalMinutes, app._id, app.company_id, uid);
	}

	await vk.baseDao.adds({ dbName: 'hrm-attendance-leaverecord', dataJson: records });
}

// ==================== 多人加班核心处理 ====================
async function handleOvertime(app, util, uid) {
	const { vk, db, _ } = util;
	const formData = app.form_data;

	// 兼容单人和多人
	let employeeIds = [];
	if (Array.isArray(formData.employee_ids) && formData.employee_ids.length > 0) {
		employeeIds = formData.employee_ids;
	} else if (app.applicant_id) {
		employeeIds = [app.applicant_id];
	}

	if (employeeIds.length === 0) throw new Error('加班人员不能为空');
	if (!Array.isArray(formData.items) || formData.items.length === 0) throw new Error('加班明细不能为空');

	const overtimeRule = await getOvertimeRule(util);
	if (!overtimeRule) throw new Error('未配置加班规则');

	const punchRule = await getPunchRule(util);
	const windowConfig = await getPunchWindow(punchRule, vk);

	const paramsRes = await vk.callFunction({ url: 'admin/hrm/attendance/pub/getParams', data: {} });
	const params = paramsRes.code === 0 ? paramsRes.rows : {};
	const lateThreshold = params.late_threshold_minutes || 0;
	const earlyThreshold = params.early_threshold_minutes || 0;

	const weekdayRatio = overtimeRule.weekday_overtime_ratio || 1.5;
	const weekendRatio = overtimeRule.weekend_overtime_ratio || 2.0;
	const holidayRatio = overtimeRule.holiday_overtime_ratio || 3.0;
	const maxDailyMinutes = (overtimeRule.max_daily_overtime || 0) * 60;
	const minUnitMinutes = overtimeRule.min_calculate_unit || 1;

	const finalRecords = [];

	// 遍历每个人，分别校验打卡、算时长
	for (const empId of employeeIds) {
		const dayPunchMap = new Map();
		const missingErrors = [];

		// 1. 缺卡校验
		for (const item of formData.items) {
			const overtimeDate = item.overtime_date;
			if (!overtimeDate) continue;

			const dayStartTs = new Date(overtimeDate + 'T00:00:00').getTime();
			const dayEndTs = new Date(overtimeDate + 'T23:59:59.999').getTime();

			const clockRes = await vk.baseDao.selects({
				dbName: 'hrm-clockin',
				whereJson: {
					employee_id: empId,
					type: '公司卡',
					clockintime: db.command.gte(dayStartTs).and(db.command.lte(dayEndTs))
				},
				sortArr: [{ name: 'clockintime', type: 'asc' }]
			});

			const remedyRes = await vk.baseDao.selects({
				dbName: 'bpmn-application-form',
				whereJson: {
					applicant_id: empId,
					form_type_code: 'MISS_PUNCH_RECORD',
					status: 'approved',
					'form_data.miss_date': overtimeDate
				}
			});

			const punchTimes = [];
			clockRes.rows.forEach(p => {
				const hhmm = extractHHmmFromTimestamp(p.clockintime);
				if (hhmm && !punchTimes.includes(hhmm)) punchTimes.push(hhmm);
			});
			remedyRes.rows.forEach(r => {
				const fd = r.form_data;
				if (fd && fd.miss_time && !punchTimes.includes(fd.miss_time)) punchTimes.push(fd.miss_time);
			});
			punchTimes.sort((a, b) => toMinutes(a) - toMinutes(b));

			dayPunchMap.set(overtimeDate, punchTimes);

			const usedPunchIndexes = new Set();
			const checkSegment = (range, label) => {
				if (!range || range.length !== 2) return;
				const segStartMin = toMinutes(range[0]);
				const segEndMin = toMinutes(range[1]);

				const inWindowStart = segStartMin - windowConfig.inBefore;
				const inWindowEnd = segStartMin + windowConfig.inAfter;
				const outWindowStart = segEndMin - windowConfig.outBefore;
				const outWindowEnd = segEndMin + windowConfig.outAfter;

				let hasInPunch = false, hasOutPunch = false;
				for (let i = 0; i < punchTimes.length; i++) {
					if (usedPunchIndexes.has(i)) continue;
					const pMin = toMinutes(punchTimes[i]);
					if (!hasInPunch && pMin >= inWindowStart && pMin <= inWindowEnd) {
						hasInPunch = true; usedPunchIndexes.add(i);
					}
					if (!hasOutPunch && pMin >= outWindowStart && pMin <= outWindowEnd) {
						hasOutPunch = true; usedPunchIndexes.add(i);
					}
				}

				if (!hasInPunch) missingErrors.push(`${empId} ${overtimeDate} ${label}缺签到卡`);
				if (!hasOutPunch) missingErrors.push(`${empId} ${overtimeDate} ${label}缺签退卡`);
			};

			checkSegment(item.morning_range, '上午');
			checkSegment(item.afternoon_range, '下午');
		}

		if (missingErrors.length > 0) {
			throw new Error(`加班汇入失败：${missingErrors.join('；')}`);
		}

		// 2. 算时长
		for (const item of formData.items) {
			const overtimeDate = item.overtime_date;
			if (!overtimeDate) continue;

			const overtimeDateTimestamp = new Date(overtimeDate).getTime();
			const punchTimes = dayPunchMap.get(overtimeDate) || [];

			let totalMinutes = 0, totalLateMinutes = 0, totalEarlyMinutes = 0;

			if (item.morning_range) {
				const res = calcActualRangeMinutes(punchTimes, item.morning_range, windowConfig, lateThreshold, earlyThreshold);
				totalMinutes += res.minutes; totalLateMinutes += res.late; totalEarlyMinutes += res.early;
			}
			if (item.afternoon_range) {
				const res = calcActualRangeMinutes(punchTimes, item.afternoon_range, windowConfig, lateThreshold, earlyThreshold);
				totalMinutes += res.minutes; totalLateMinutes += res.late; totalEarlyMinutes += res.early;
			}

			if (totalMinutes <= 0) continue;
			totalMinutes = Math.ceil(totalMinutes / minUnitMinutes) * minUnitMinutes;

			if (maxDailyMinutes > 0) {
				const dayStartTs = new Date(overtimeDate + 'T00:00:00').getTime();
				const dayEndTs = new Date(overtimeDate + 'T23:59:59.999').getTime();
				const existDailyRes = await vk.baseDao.selects({
					dbName: 'hrm-attendance-overtimerecord',
					whereJson: {
						employee_id: empId,
						overtime_date: db.command.gte(dayStartTs).and(db.command.lte(dayEndTs)),
						import_status: 1
					}
				});
				const existDailyMinutes = existDailyRes.rows.reduce((sum, r) => sum + (r.total_minutes || 0), 0);
				if (existDailyMinutes + totalMinutes > maxDailyMinutes) {
					const allowed = Math.max(0, maxDailyMinutes - existDailyMinutes);
					if (allowed <= 0) continue;
					totalMinutes = allowed;
				}
			}

			const dayType = await getDayType(util, overtimeDate);
			let overtimeRatio = weekdayRatio;
			if (dayType === 2) overtimeRatio = weekendRatio;
			else if (dayType === 3) overtimeRatio = holidayRatio;

			finalRecords.push({
				employee_id: empId,
				company_id: app.company_id,
				oa_instance_id: app._id,
				overtime_date: overtimeDateTimestamp,
				total_minutes: totalMinutes,
				late_minutes: totalLateMinutes,
				early_minutes: totalEarlyMinutes,
				overtime_type: formData.overtime_type || 'paid',
				overtime_ratio: overtimeRatio,
				day_type: dayType,
				morning_range: item.morning_range,
				afternoon_range: item.afternoon_range,
				import_status: 1,
				update_id: uid,
				update_date: Date.now()
			});
		}
	}

	if (finalRecords.length === 0) throw new Error('加班时长为0或已超过每日加班上限');

	await vk.baseDao.adds({ dbName: 'hrm-attendance-overtimerecord', dataJson: finalRecords });

	// 3. 调休额度增加
	if (formData.overtime_type === 'compensatory') {
		const empCompMap = {};
		for (const rec of finalRecords) {
			const compMins = Math.floor(rec.total_minutes * (rec.overtime_ratio || 1.0));
			if (!empCompMap[rec.employee_id]) empCompMap[rec.employee_id] = 0;
			empCompMap[rec.employee_id] += compMins;
		}

		const compRule = await getCompRule(util);
		const ratio = compRule.overtime_to_comp_ratio || 1.0;

		for (const [empId, totalCompMinutes] of Object.entries(empCompMap)) {
			if (totalCompMinutes > 0) {
				const addMinutes = Math.floor(totalCompMinutes * ratio);
				await addCompLeaveBalance(util, empId, addMinutes, app._id, app.company_id, uid, compRule);
			}
		}
	}
}

// ==================== 基础工具函数 ====================
function getMinUnitMinutes(minUnit) {
	if (minUnit === 1) return 480; 
	if (minUnit === 2) return 240; 
	return 60; 
}

function roundByMinUnit(minutes, minUnit) {
	const unitMinutes = getMinUnitMinutes(minUnit);
	return Math.ceil(minutes / unitMinutes) * unitMinutes;
}

async function getCompRule(util) {
	const { vk } = util;
	const res = await vk.baseDao.selects({
		dbName: 'hrm-attendance-comprule',
		whereJson: { status: true },
		limit: 1
	});
	return res.rows.length > 0 ? res.rows[0] : { min_unit: 1, min_unit_minutes: 60, max_accumulate_minutes: 0, overtime_to_comp_ratio: 1.0 };
}

async function getOvertimeRule(util) {
	const { vk } = util;
	const res = await vk.baseDao.selects({
		dbName: 'hrm-attendance-overtimerule',
		whereJson: { status: true },
		limit: 1
	});
	return res.rows.length > 0 ? res.rows[0] : null;
}

async function getPunchRule(util) {
	const { vk } = util;
	const res = await vk.baseDao.selects({
		dbName: 'hrm-attendance-punchrule',
		whereJson: { rule_name: '加班打卡', status: true },
		limit: 1
	});
	return res.rows.length > 0 ? res.rows[0] : null;
}

async function getPunchWindow(punchRule, vk) {
	if (!punchRule) {
		const res = await vk.baseDao.selects({
			dbName: 'hrm-attendance-punchrule',
			whereJson: { rule_name: '加班打卡', status: true },
			limit: 1
		});
		punchRule = res.rows.length > 0 ? res.rows[0] : null;
	}
	if (punchRule) {
		return {
			inBefore: punchRule.sign_in_before_minutes ?? 60,
			inAfter: punchRule.sign_in_after_minutes ?? 30,
			outBefore: punchRule.sign_out_before_minutes ?? 30,
			outAfter: punchRule.sign_out_after_minutes ?? 120
		};
	}
	return { inBefore: 60, inAfter: 30, outBefore: 30, outAfter: 120 };
}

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

function calcMinutesBetween(startStr, endStr) {
	if (!startStr || !endStr) return 0;
	const start = new Date(`2000-01-01T${startStr}:00`);
	const end = new Date(`2000-01-01T${endStr}:00`);
	if (end <= start) return 0;
	return (end - start) / (1000 * 60);
}

function formatMinutes(minutes) {
	if (!minutes || minutes <= 0) return '0分钟';
	minutes = Math.round(minutes);
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	if (h > 0 && m > 0) return `${h}小时${m}分钟`;
	if (h > 0) return `${h}小时`;
	return `${m}分钟`;
}

function calcActualRangeMinutes(punchTimes, range, window, lateThreshold = 0, earlyThreshold = 0) {
	if (!range || !Array.isArray(range) || range.length !== 2) return { minutes: 0, late: 0, early: 0 };

	const segStart = toMinutes(range[0]);
	const segEnd = toMinutes(range[1]);
	const { inBefore, inAfter, outBefore, outAfter } = window;

	let actualIn = null, minInDiff = Infinity;
	let actualOut = null, minOutDiff = Infinity;

	for (let i = 0; i < punchTimes.length; i++) {
		const pMin = toMinutes(punchTimes[i]);
		if (pMin >= segStart - inBefore && pMin <= segStart + inAfter) {
			const diff = Math.abs(pMin - segStart);
			if (diff < minInDiff) { minInDiff = diff; actualIn = pMin; }
		}
		if (pMin >= segEnd - outBefore && pMin <= segEnd + outAfter) {
			const diff = Math.abs(pMin - segEnd);
			if (diff < minOutDiff) { minOutDiff = diff; actualOut = pMin; }
		}
	}

	if (actualIn === null || actualOut === null || actualIn >= actualOut) {
		return { minutes: 0, late: 0, early: 0 };
	}

	let actualWorkMinutes = actualOut - actualIn;
	let planWorkMinutes = segEnd - segStart;

	let lateDiff = actualIn - segStart;
	let deductLate = lateDiff > lateThreshold ? lateDiff : 0;

	let earlyDiff = segEnd - actualOut;
	let deductEarly = earlyDiff > earlyThreshold ? earlyDiff : 0;

	let effectiveWorkMinutes = actualWorkMinutes - deductLate - deductEarly;
	if (effectiveWorkMinutes < 0) effectiveWorkMinutes = 0;

	return { minutes: Math.min(effectiveWorkMinutes, planWorkMinutes), late: deductLate, early: deductEarly };
}

async function getDayType(util, dateStr) {
	const { vk } = util;
	try {
		const year = new Date(dateStr).getFullYear();
		const res = await vk.baseDao.selects({
			dbName: 'hrm-attendance-calendar',
			whereJson: { calendar_date: dateStr, year },
			limit: 1
		});
		if (res.rows.length > 0) {
			const t = res.rows[0].date_type;
			if (t === 2) return 2;
			if (t === 3) return 3;
			return 1;
		}
	} catch (e) {}
	const day = new Date(dateStr).getDay();
	return (day === 0 || day === 6) ? 2 : 1;
}

async function addCompLeaveBalance(util, employeeId, minutes, refId, company_id, uid, compRule) {
	const { vk, db } = util;
	const year = new Date().getFullYear();
	const leaveTypeCode = 'compensatory';
	const nowTime = Date.now();

	const balanceRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-leavebalance',
		whereJson: { employee_id: employeeId, leave_type_id: leaveTypeCode, year },
		limit: 1
	});

	let oldTotal = 0;
	let oldRemain = 0;
	let newTotal = minutes;

	if (balanceRes.rows.length > 0) {
		const balance = balanceRes.rows[0];
		oldTotal = balance.total_minutes || 0;
		oldRemain = oldTotal - (balance.used_minutes || 0);
		newTotal = oldTotal + minutes;
		if (compRule && compRule.max_accumulate_minutes > 0 && newTotal > compRule.max_accumulate_minutes) {
			newTotal = compRule.max_accumulate_minutes;
		}
		await vk.baseDao.updateById({
			dbName: 'hrm-attendance-leavebalance',
			id: balance._id,
			dataJson: { total_minutes: newTotal, update_id: uid, update_date: nowTime }
		});
	} else {
		if (compRule && compRule.max_accumulate_minutes > 0 && newTotal > compRule.max_accumulate_minutes) {
			newTotal = compRule.max_accumulate_minutes;
		}
		await vk.baseDao.add({
			dbName: 'hrm-attendance-leavebalance',
			dataJson: {
				employee_id: employeeId, company_id: company_id, leave_type_id: leaveTypeCode, year,
				total_minutes: newTotal, used_minutes: 0, status: true, update_id: uid, update_date: nowTime
			}
		});
	}

	const changeAmount = newTotal - oldTotal;
	if (changeAmount !== 0) {
		await vk.baseDao.add({
			dbName: 'hrm-attendance-leavebalancelog',
			dataJson: {
				employee_id: employeeId, company_id: company_id, leave_type_id: leaveTypeCode, year,
				change_type: 2, change_amount: changeAmount,
				before_balance: oldRemain, after_balance: newTotal - (balanceRes.rows[0]?.used_minutes || 0),
				ref_id: refId || '', ref_type: 'overtime',
				remark: `加班转调休${formatMinutes(changeAmount)}`,
				update_id: uid, update_date: nowTime
			}
		});
	}
}

async function deductLeaveBalance(util, employeeId, leaveTypeCode, leaveTypeName, minutes, refId, company_id, uid) {
	const { vk, db } = util;
	const year = new Date().getFullYear();
	const nowTime = Date.now();

	const balanceRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-leavebalance',
		whereJson: { employee_id: employeeId, leave_type_id: leaveTypeCode, year },
		limit: 1
	});

	if (balanceRes.rows.length === 0) {
		throw new Error(`员工${employeeId}没有${leaveTypeName || leaveTypeCode}的额度记录`);
	}

	const balance = balanceRes.rows[0];
	const oldUsed = balance.used_minutes || 0;
	const oldRemain = (balance.total_minutes || 0) - oldUsed;

	if (oldRemain < minutes) {
		throw new Error(`${leaveTypeName || leaveTypeCode}额度不足（剩余${formatMinutes(oldRemain)}，需要${formatMinutes(minutes)}）`);
	}

	const newUsed = oldUsed + minutes;
	const newRemain = (balance.total_minutes || 0) - newUsed;

	await vk.baseDao.updateById({
		dbName: 'hrm-attendance-leavebalance',
		id: balance._id,
		dataJson: { used_minutes: newUsed, update_id: uid, update_date: nowTime }
	});

	await vk.baseDao.add({
		dbName: 'hrm-attendance-leavebalancelog',
		dataJson: {
			employee_id: employeeId, company_id: company_id, leave_type_id: leaveTypeCode, year,
			change_type: 4, change_amount: -minutes,
			before_balance: oldRemain, after_balance: newRemain,
			ref_id: refId || '', ref_type: leaveTypeCode === 'compensatory' ? 'compensatory' : 'leave',
			remark: `${leaveTypeName || leaveTypeCode}扣减`,
			update_id: uid, update_date: nowTime
		}
	});
}