module.exports = {
	main: async (event) => {
		let {
			data = {}, userInfo, util
		} = event;
		let {
			vk,
			db
		} = util;
		let {
			_id,
			uid
		} = data;
		if (!_id) return {
			code: -1,
			msg: '缺少申请ID'
		};

		const dbName = 'bpmn-application-form';
		let app = await vk.baseDao.findById({
			dbName,
			id: _id
		});
		if (!app) return {
			code: -1,
			msg: '申请不存在'
		};

		if (app.status !== 'approved' || (app.import_status !== 0 && app.import_status !== 2)) {
			return {
				code: -1,
				msg: '当前状态不允许汇入'
			};
		}

		const configRes = await vk.baseDao.selects({
			dbName: 'hrm-attendance-importconfig',
			whereJson: {},
			limit: 1,
			fieldJson: {
				import_codes: true
			}
		});
		let allowedCodes = configRes.rows[0]?.import_codes || [];
		if (!allowedCodes.includes(app.form_type_code)) {
			return {
				code: -1,
				msg: '该表单类型未配置允许汇入'
			};
		}

		try {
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

			await vk.baseDao.updateById({
				dbName,
				id: _id,
				dataJson: {
					import_status: 1,
					import_time: Date.now(),
					import_operator: uid,
					update_id: uid,
					update_date: Date.now()
				}
			});
			return {
				code: 0,
				msg: '汇入成功'
			};
		} catch (e) {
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
			return {
				code: -1,
				msg: e.message
			};
		}
	}
};

// ==================== 公共：按最小单位取整 ====================
function getMinUnitMinutes(minUnit) {
	if (minUnit === 1) return 480; // 按天
	if (minUnit === 2) return 240; // 按半天
	return 60; // 按小时
}

function roundByMinUnit(minutes, minUnit) {
	const unitMinutes = getMinUnitMinutes(minUnit);
	return Math.ceil(minutes / unitMinutes) * unitMinutes;
}

// ==================== 公共：获取调休规则 ====================
async function getCompRule(util) {
	const {
		vk
	} = util;
	const res = await vk.baseDao.selects({
		dbName: 'hrm-attendance-comprule',
		whereJson: {
			status: true
		},
		limit: 1
	});
	if (res.rows.length > 0) {
		return res.rows[0];
	}
	return {
		min_unit: 1,
		min_unit_minutes: 60,
		max_accumulate_minutes: 0,
		overtime_to_comp_ratio: 1.0,
		valid_period: 3,
		auto_expire: true
	};
}

// ==================== 公共：时间格式化 ====================
function minutesToHHmm(minutes) {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ==================== 公共：获取打卡规则窗口 ====================
async function getPunchWindow(punchRule, vk) {
	if (!punchRule) {
		const overtimeRuleRes = await vk.baseDao.selects({
			dbName: 'hrm-attendance-punchrule',
			whereJson: {
				rule_name: '加班打卡',
				status: true
			},
			limit: 1
		});
		punchRule = overtimeRuleRes.rows.length > 0 ? overtimeRuleRes.rows[0] : null;
	}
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

// ==================== 调休单 ====================
async function handleCompensatory(app, util, uid) {
	// ... (保持你原有的代码不变)
	const {
		vk,
		db
	} = util;
	const formData = app.form_data;
	const employeeId = app.applicant_id;

	if (!formData || !Array.isArray(formData.items) || formData.items.length === 0) {
		throw new Error('调休明细不能为空');
	}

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
		whereJson: {
			employee_id: employeeId,
			leave_type_id: 'compensatory',
			year: year
		},
		limit: 1
	});

	if (balanceRes.rows.length === 0) throw new Error('暂无调休假额度，请先通过加班申请积累调休');
	const balance = balanceRes.rows[0];
	const remaining = (balance.total_minutes || 0) - (balance.used_minutes || 0);
	if (remaining < totalMinutes) {
		throw new Error(`调休假额度不足（剩余${formatMinutes(remaining)}，需要${formatMinutes(totalMinutes)}）`);
	}

	const newUsed = (balance.used_minutes || 0) + totalMinutes;
	await vk.baseDao.updateById({
		dbName: 'hrm-attendance-leavebalance',
		id: balance._id,
		dataJson: {
			used_minutes: newUsed,
			update_id: uid,
			update_date: Date.now()
		}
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

// ==================== 出差单 ====================
async function handleTrip(app, util, uid) {
	// ... (保持你原有的代码不变)
	const {
		vk,
		db
	} = util;
	const formData = app.form_data;
	const employeeId = app.applicant_id;

	if (!formData || !Array.isArray(formData.items) || formData.items.length === 0) {
		throw new Error('出差明细不能为空');
	}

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
			const nextDayStart = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1)
				.getTime();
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
	await vk.baseDao.adds({
		dbName: 'hrm-attendance-triprecord',
		dataJson: records
	});
}

// ==================== 请假单 ====================
async function handleLeave(app, util, uid) {
	// ... (保持你原有的代码不变)
	const {
		vk,
		db
	} = util;
	const formData = app.form_data;
	const employeeId = app.applicant_id;

	if (!formData || !Array.isArray(formData.items) || formData.items.length === 0) {
		throw new Error('请假明细不能为空');
	}

	const leaveTypeCode = formData.leave_type;
	if (!leaveTypeCode) throw new Error('请假类型不能为空');

	const leaveTypeRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-leave',
		whereJson: {
			leave_code: leaveTypeCode
		},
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
		await deductLeaveBalance(util, employeeId, leaveTypeCode, leaveTypeName, totalMinutes, app._id, app
			.company_id, uid);
	}

	await vk.baseDao.adds({
		dbName: 'hrm-attendance-leaverecord',
		dataJson: records
	});
}


// ==================== 加班单（★ 重点修改：支持多人） ====================
async function handleOvertime(app, util, uid) {
	const {
		vk,
		db,
		_
	} = util;
	const formData = app.form_data;

	if (!formData || !Array.isArray(formData.items) || formData.items.length === 0) {
		throw new Error('加班明细不能为空');
	}

	// 1. 提取本次涉及到的所有员工（兼容旧版只有 applicant_id 的情况）
	const employeeIds = formData.employee_ids && formData.employee_ids.length > 0 ?
		formData.employee_ids : [app.applicant_id];

	// 2. 获取全局的系统参数和规则（因为所有人共用同一套表单数据，这些配置只需查一次）
	const paramsRes = await vk.callFunction({
		url: 'admin/hrm/attendance/pub/getParams',
		data: {}
	});
	const params = paramsRes.code === 0 ? paramsRes.rows : {};
	const lateThreshold = params.late_threshold_minutes || 0;
	const earlyThreshold = params.early_threshold_minutes || 0;

	// 强制查询专用的“加班打卡”规则
	const otPunchRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-punchrule',
		whereJson: {
			rule_name: '加班打卡',
			status: true
		},
		limit: 1
	});
	const punchRule = otPunchRes.rows.length > 0 ? otPunchRes.rows[0] : null;
	const windowConfig = await getPunchWindow(punchRule, vk);

	// 3. 遍历每一个员工，分别计算他们的加班数据
	for (const employeeId of employeeIds) {
		console.log(`================ [开始处理员工: ${employeeId}] ================`);

		// 获取该员工所属部门的考勤组规则
		const empRes = await vk.baseDao.selects({
			dbName: 'hrm-employees',
			whereJson: {
				employee_id: employeeId
			},
			limit: 1
		});
		const departmentId = empRes.rows.length > 0 ? empRes.rows[0].department_id : '';

		const groupRes = await vk.baseDao.selects({
			dbName: 'hrm-attendance-group',
			whereJson: _.and([{
					status: true
				},
				_.or([{
					department_ids: departmentId
				}, {
					employee_ids: employeeId
				}])
			]),
			limit: 1
		});

		let overtimeRule = null;
		if (groupRes.rows.length > 0 && groupRes.rows[0].overtime_rule_id) {
			const ruleRes = await vk.baseDao.findById({
				dbName: 'hrm-attendance-overtimerule',
				id: groupRes.rows[0].overtime_rule_id
			});
			if (ruleRes && ruleRes.status) overtimeRule = ruleRes;
		}
		if (!overtimeRule) overtimeRule = getDefaultOvertimeRule();

		const weekdayRatio = overtimeRule.weekday_overtime_ratio || 1.5;
		const weekendRatio = overtimeRule.weekend_overtime_ratio || 2.0;
		const holidayRatio = overtimeRule.holiday_overtime_ratio || 3.0;
		const maxDailyMinutes = (overtimeRule.max_daily_overtime || 0) * 60;
		const maxMonthlyMinutes = (overtimeRule.max_monthly_overtime || 0) * 60;

		// 用于缓存该员工每天的打卡记录
		const dayPunchMap = new Map();

		// ===== 3.1 缺卡校验 =====
		const missingErrors = [];
		for (const item of formData.items) {
			const overtimeDate = item.overtime_date;
			if (!overtimeDate) continue;

			const dayStartTs = new Date(overtimeDate + 'T00:00:00').getTime();
			const dayEndTs = new Date(overtimeDate + 'T23:59:59.999').getTime();

			// 查该员工当天的打卡
			const clockRes = await vk.baseDao.selects({
				dbName: 'hrm-clockin',
				whereJson: {
					employee_id: employeeId, // ★ 单独查询当前循环到的员工
					type: '公司卡',
					clockintime: db.command.gte(dayStartTs).and(db.command.lte(dayEndTs))
				},
				sortArr: [{
					name: 'clockintime',
					type: 'asc'
				}]
			});

			// 查该员工当天的补卡
			const remedyRes = await vk.baseDao.selects({
				dbName: 'bpmn-application-form',
				whereJson: {
					applicant_id: employeeId, // ★ 单独查询当前循环到的员工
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
				if (!fd || !fd.miss_time) return;
				if (!punchTimes.includes(fd.miss_time)) punchTimes.push(fd.miss_time);
			});
			punchTimes.sort((a, b) => toMinutes(a) - toMinutes(b));

			dayPunchMap.set(overtimeDate, punchTimes);

			const usedPunchIndexes = new Set();
			const checkSegment = (range, label) => {
				if (!range || !Array.isArray(range) || range.length !== 2) return;

				const segStartMin = toMinutes(range[0]);
				const segEndMin = toMinutes(range[1]);
				const inWindowStart = segStartMin - windowConfig.inBefore;
				const inWindowEnd = segStartMin + windowConfig.inAfter;
				const outWindowStart = segEndMin - windowConfig.outBefore;
				const outWindowEnd = segEndMin + windowConfig.outAfter;

				let hasInPunch = false;
				let hasOutPunch = false;

				for (let i = 0; i < punchTimes.length; i++) {
					if (usedPunchIndexes.has(i)) continue;
					const pMin = toMinutes(punchTimes[i]);

					if (!hasInPunch && pMin >= inWindowStart && pMin <= inWindowEnd) {
						hasInPunch = true;
						usedPunchIndexes.add(i);
					}
					if (!hasOutPunch && pMin >= outWindowStart && pMin <= outWindowEnd) {
						hasOutPunch = true;
						usedPunchIndexes.add(i);
					}
					if (hasInPunch && hasOutPunch) break;
				}

				if (!hasInPunch) {
					missingErrors.push(
						`${overtimeDate} ${label}缺签到卡(范围: ${minutesToHHmm(inWindowStart)} ~ ${minutesToHHmm(inWindowEnd)})`
					);
				}
				if (!hasOutPunch) {
					missingErrors.push(
						`${overtimeDate} ${label}缺签退卡(范围: ${minutesToHHmm(outWindowStart)} ~ ${minutesToHHmm(outWindowEnd)})`
					);
				}
			};

			checkSegment(item.morning_range, '上午');
			checkSegment(item.afternoon_range, '下午');
		}

		// 如果该员工缺卡，收集错误信息（记录下是谁缺卡），但不中断循环，继续处理下一个人
		if (missingErrors.length > 0) {
			throw new Error(`员工[${employeeId}]加班汇入失败：${missingErrors.join('；')}`);
			// 注意：如果希望一个人缺卡不影响其他人，可以把 throw 改成 console.error 记录，然后 continue; 
		}

		// ===== 3.2 计算加班明细 =====
		const records = [];
		// ★ 提取申请单上的总时长（分钟）
		const applyTotalMinutes = parseFloat(formData.total_minutes) || 0;

		for (const item of formData.items) {
			const overtimeDate = item.overtime_date;
			if (!overtimeDate) continue;

			const overtimeDateTimestamp = new Date(overtimeDate).getTime();
			const punchTimes = dayPunchMap.get(overtimeDate) || [];

			let totalMinutes = 0;
			let totalLateMinutes = 0;
			let totalEarlyMinutes = 0;

			if (item.morning_range) {
				const res = calcActualRangeMinutes(punchTimes, item.morning_range, windowConfig, lateThreshold,
					earlyThreshold);
				totalMinutes += res.minutes;
				totalLateMinutes += res.late;
				totalEarlyMinutes += res.early;
			}
			if (item.afternoon_range) {
				const res = calcActualRangeMinutes(punchTimes, item.afternoon_range, windowConfig, lateThreshold,
					earlyThreshold);
				totalMinutes += res.minutes;
				totalLateMinutes += res.late;
				totalEarlyMinutes += res.early;
			}

			if (totalMinutes <= 0) continue;

			// 按最小单位取整
			const minUnitMinutes = overtimeRule.min_calculate_unit || 1;
			totalMinutes = Math.ceil(totalMinutes / minUnitMinutes) * minUnitMinutes;

			// 每日上限校验
			if (maxDailyMinutes > 0) {
				const dayStartTs = new Date(overtimeDate + 'T00:00:00').getTime();
				const dayEndTs = new Date(overtimeDate + 'T23:59:59.999').getTime();
				const existDailyRes = await vk.baseDao.selects({
					dbName: 'hrm-attendance-overtimerecord',
					whereJson: {
						employee_id: employeeId,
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

			records.push({
				employee_id: employeeId, // ★ 写入当前员工
				company_id: app.company_id,
				oa_instance_id: app._id,
				overtime_date: overtimeDateTimestamp,
				total_minutes: totalMinutes, // 打卡实际算出的有效时长
				apply_total_minutes: applyTotalMinutes, // 申请单上的总时长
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

		if (records.length === 0) {
			console.log(`[handleOvertime] 员工 ${employeeId} 加班时长为0或已超上限，跳过`);
			continue; // 处理下一个员工
		}

		// ===== 3.3 每月上限校验 =====
		if (maxMonthlyMinutes > 0) {
			// ... (保留你原本的月上限校验逻辑，注意 where 条件里带上 employee_id)
			const months = new Set(records.map(r => {
				const d = new Date(r.overtime_date);
				return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
			}));

			for (const monthStr of months) {
				const [y, m] = monthStr.split('-').map(Number);
				const monthStartTs = new Date(y, m - 1, 1).getTime();
				const monthEndTs = new Date(y, m, 0, 23, 59, 59, 999).getTime();

				const existMonthlyRes = await vk.baseDao.selects({
					dbName: 'hrm-attendance-overtimerecord',
					whereJson: {
						employee_id: employeeId, // ★ 带上员工ID
						overtime_date: db.command.gte(monthStartTs).and(db.command.lte(monthEndTs)),
						import_status: 1
					}
				});
				const existMonthlyMinutes = existMonthlyRes.rows.reduce((sum, r) => sum + (r.total_minutes || 0),
					0);
				const thisMonthRecords = records.filter(r => {
					const d = new Date(r.overtime_date);
					return d.getFullYear() === y && (d.getMonth() + 1) === m;
				});
				const thisMonthMinutes = thisMonthRecords.reduce((sum, r) => sum + r.total_minutes, 0);

				if (existMonthlyMinutes + thisMonthMinutes > maxMonthlyMinutes) {
					const allowed = Math.max(0, maxMonthlyMinutes - existMonthlyMinutes);
					if (allowed <= 0) {
						// 移除该月所有记录
						for (let i = records.length - 1; i >= 0; i--) {
							const d = new Date(records[i].overtime_date);
							if (d.getFullYear() === y && (d.getMonth() + 1) === m) records.splice(i, 1);
						}
					} else {
						// 截断
						let remaining = allowed;
						for (let i = records.length - 1; i >= 0; i--) {
							const d = new Date(records[i].overtime_date);
							if (d.getFullYear() === y && (d.getMonth() + 1) === m) {
								if (records[i].total_minutes <= remaining) {
									remaining -= records[i].total_minutes;
								} else {
									records[i].total_minutes = remaining;
									remaining = 0;
								}
							}
						}
					}
				}
			}
		}

		if (records.length === 0) {
			console.log(`[handleOvertime] 员工 ${employeeId} 加班时长已超每月上限，跳过`);
			continue;
		}

		// ===== 3.4 写入加班记录 =====
		await vk.baseDao.adds({
			dbName: 'hrm-attendance-overtimerecord',
			dataJson: records
		});

		// ===== 3.5 调休类型加班 → 增加调休额度 =====
		if (formData.overtime_type === 'compensatory') {
			const totalCompMinutes = records.reduce((sum, r) => {
				return sum + Math.floor(r.total_minutes * (r.overtime_ratio || 1.0));
			}, 0);

			if (totalCompMinutes > 0) {
				const compRule = await getCompRule(util);
				const ratio = compRule.overtime_to_comp_ratio || 1.0;
				const addMinutes = Math.floor(totalCompMinutes * ratio);
				await addCompLeaveBalance(util, employeeId, addMinutes, app._id, app.company_id, uid, compRule);
			}
		}

		console.log(`================ [员工 ${employeeId} 处理完成] ================\n`);
	}
}


// ==================== 其余辅助函数保持原样 ====================
// calcActualRangeMinutes
// getDayType
// addCompLeaveBalance
// deductLeaveBalance
// extractHHmmFromTimestamp
// toMinutes
// calcMinutesBetween
// formatMinutes
// getDefaultOvertimeRule

function calcActualRangeMinutes(punchTimes, range, window, lateThreshold = 0, earlyThreshold = 0) {
	if (!range || !Array.isArray(range) || range.length !== 2) return {
		minutes: 0,
		late: 0,
		early: 0
	};

	const segStart = toMinutes(range[0]);
	const segEnd = toMinutes(range[1]);
	const {
		inBefore,
		inAfter,
		outBefore,
		outAfter
	} = window;

	let actualIn = null,
		minInDiff = Infinity;
	let actualOut = null,
		minOutDiff = Infinity;

	for (let i = 0; i < punchTimes.length; i++) {
		const pMin = toMinutes(punchTimes[i]);
		if (pMin >= segStart - inBefore && pMin <= segStart + inAfter) {
			const diff = Math.abs(pMin - segStart);
			if (diff < minInDiff) {
				minInDiff = diff;
				actualIn = pMin;
			}
		}
		if (pMin >= segEnd - outBefore && pMin <= segEnd + outAfter) {
			const diff = Math.abs(pMin - segEnd);
			if (diff < minOutDiff) {
				minOutDiff = diff;
				actualOut = pMin;
			}
		}
	}

	if (actualIn === null || actualOut === null || actualIn >= actualOut) {
		return {
			minutes: 0,
			late: 0,
			early: 0
		};
	}

	let actualWorkMinutes = actualOut - actualIn;
	let planWorkMinutes = segEnd - segStart;
	let lateDiff = actualIn - segStart;
	let deductLate = lateDiff > lateThreshold ? lateDiff : 0;
	let earlyDiff = segEnd - actualOut;
	let deductEarly = earlyDiff > earlyThreshold ? earlyDiff : 0;

	let effectiveWorkMinutes = actualWorkMinutes - deductLate - deductEarly;
	if (effectiveWorkMinutes < 0) effectiveWorkMinutes = 0;

	return {
		minutes: Math.min(effectiveWorkMinutes, planWorkMinutes),
		late: deductLate,
		early: deductEarly
	};
}

async function getDayType(util, dateStr) {
	const {
		vk
	} = util;
	try {
		const year = new Date(dateStr).getFullYear();
		const res = await vk.baseDao.selects({
			dbName: 'hrm-attendance-calendar',
			whereJson: {
				calendar_date: dateStr,
				year
			},
			limit: 1
		});
		if (res.rows.length > 0) {
			const t = res.rows[0].date_type;
			if (t === 2) return 2;
			if (t === 3) return 3;
			return 1;
		}
	} catch (e) {
		console.error('查询日期类型失败:', e.message);
	}
	const day = new Date(dateStr).getDay();
	return (day === 0 || day === 6) ? 2 : 1;
}

async function addCompLeaveBalance(util, employeeId, minutes, refId, company_id, uid, compRule) {
	const {
		vk
	} = util;
	const year = new Date().getFullYear();
	const leaveTypeCode = 'compensatory';
	const nowTime = Date.now();

	const balanceRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-leavebalance',
		whereJson: {
			employee_id: employeeId,
			leave_type_id: leaveTypeCode,
			year: year
		},
		limit: 1
	});

	let oldTotal = 0,
		oldRemain = 0,
		newTotal = minutes;

	if (balanceRes.rows.length > 0) {
		const balance = balanceRes.rows[0];
		oldTotal = balance.total_minutes || 0;
		oldRemain = oldTotal - (balance.used_minutes || 0);
		newTotal = oldTotal + minutes;

		if (compRule && compRule.max_accumulate_minutes > 0) {
			if (newTotal > compRule.max_accumulate_minutes) newTotal = compRule.max_accumulate_minutes;
		}

		await vk.baseDao.updateById({
			dbName: 'hrm-attendance-leavebalance',
			id: balance._id,
			dataJson: {
				total_minutes: newTotal,
				update_id: uid,
				update_date: nowTime
			}
		});
	} else {
		if (compRule && compRule.max_accumulate_minutes > 0) {
			if (newTotal > compRule.max_accumulate_minutes) newTotal = compRule.max_accumulate_minutes;
		}

		await vk.baseDao.add({
			dbName: 'hrm-attendance-leavebalance',
			dataJson: {
				employee_id: employeeId,
				company_id: company_id,
				leave_type_id: leaveTypeCode,
				year: year,
				total_minutes: newTotal,
				used_minutes: 0,
				status: true,
				update_id: uid,
				update_date: nowTime
			}
		});
	}

	const changeAmount = newTotal - oldTotal;
	if (changeAmount !== 0) {
		await vk.baseDao.add({
			dbName: 'hrm-attendance-leavebalancelog',
			dataJson: {
				employee_id: employeeId,
				company_id: company_id,
				leave_type_id: leaveTypeCode,
				year: year,
				change_type: 2,
				change_amount: changeAmount,
				before_balance: oldRemain,
				after_balance: newTotal - (balanceRes.rows[0]?.used_minutes || 0),
				ref_id: refId || '',
				ref_type: 'overtime',
				remark: `加班转调休${formatMinutes(changeAmount)}`,
				update_id: uid,
				update_date: nowTime
			}
		});
	}
}

async function deductLeaveBalance(util, employeeId, leaveTypeCode, leaveTypeName, minutes, refId, company_id, uid) {
	const {
		vk
	} = util;
	const year = new Date().getFullYear();
	const nowTime = Date.now();

	const balanceRes = await vk.baseDao.selects({
		dbName: 'hrm-attendance-leavebalance',
		whereJson: {
			employee_id: employeeId,
			leave_type_id: leaveTypeCode,
			year: year
		},
		limit: 1
	});

	if (balanceRes.rows.length === 0) {
		throw new Error(`员工${employeeId}没有${leaveTypeName || leaveTypeCode}的额度记录`);
	}

	const balance = balanceRes.rows[0];
	const oldUsed = balance.used_minutes || 0;
	const oldRemain = (balance.total_minutes || 0) - oldUsed;

	if (oldRemain < minutes) {
		throw new Error(
			`${leaveTypeName || leaveTypeCode}额度不足（剩余${formatMinutes(oldRemain)}，需要${formatMinutes(minutes)}）`);
	}

	const newUsed = oldUsed + minutes;
	const newRemain = (balance.total_minutes || 0) - newUsed;

	await vk.baseDao.updateById({
		dbName: 'hrm-attendance-leavebalance',
		id: balance._id,
		dataJson: {
			used_minutes: newUsed,
			update_id: uid,
			update_date: nowTime
		}
	});

	await vk.baseDao.add({
		dbName: 'hrm-attendance-leavebalancelog',
		dataJson: {
			employee_id: employeeId,
			company_id: company_id,
			leave_type_id: leaveTypeCode,
			year: year,
			change_type: 4,
			change_amount: -minutes,
			before_balance: oldRemain,
			after_balance: newRemain,
			ref_id: refId || '',
			ref_type: leaveTypeCode === 'compensatory' ? 'compensatory' : 'leave',
			remark: `${leaveTypeName || leaveTypeCode}扣减`,
			update_id: uid,
			update_date: nowTime
		}
	});
}

function extractHHmmFromTimestamp(timestamp) {
	if (!timestamp) return null;
	const date = new Date(timestamp);
	const hours = String(date.getHours()).padStart(2, '0');
	const minutes = String(date.getMinutes()).padStart(2, '0');
	return `${hours}:${minutes}`;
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

function getDefaultOvertimeRule() {
	return {
		min_calculate_unit: 30,
		overtime_to_comp_ratio: 1.0
	};
}