/**
 * 同步海康人员编号：从 hrm-clockin 抓取 employee_id 为空的打卡记录
 * 按 personName 匹配 hrm-employees.employee_name，把 personNo 写入 hrm-employees.personHKNo
 * 同时回填 hrm-clockin 中对应记录的 employee_id / employee_name / company_id / department_id
 *
 * 匹配规则：
 *   1. 人事系统未找到同名员工 → 跳过
 *   2. 先按 personHKNo 精确匹配：对打卡中每个 personNo，查找 hrm-employees.personHKNo === personNo
 *        - 唯一命中 → 匹配该员工，回填该 personNo 的打卡记录
 *        - 多人命中 → 跳过该 personNo
 *   3. 若没有任何 personNo 命中 personHKNo：
 *        - 仅 1 个 personNo 且 1 个同名员工 → 直接匹配并写入 personHKNo
 *        - 其他情况（多 personNo 无匹配 / 多员工无匹配）→ 跳过并提示
 *   4. 同名下多个 personNo 时，只要其中一个命中 personHKNo 即可更新/回填，
 *      其余未命中的 personNo 打卡记录单独跳过提示
 */

module.exports = {
	main: async (event) => {
		const {
			data = {}, util
		} = event;
		const {
			vk,
			_
		} = util;
		const {
			uid
		} = data;

		let res = {
			code: 0,
			msg: 'ok'
		};

		try {
			const action = data.action || 'syncPersonHKNo';
			const dryRun = data.dryRun === true;

			switch (action) {
				case 'syncPersonHKNo':
				case 'syncJobNumber': {
					const result = await syncPersonHKNo(vk, _, uid, {
						dryRun,
						personNames: data.personNames || [],
						beginDate: data.beginDate,
						endDate: data.endDate
					});
					res.rows = {
						updated: result.updated,
						skipped: result.skipped,
						summary: result.summary
					};
					res.msg =
						`更新 ${result.updated.length} 人，跳过 ${result.skipped.length} 人，回填打卡记录 ${result.summary.totalClockinBackfilled} 条${dryRun ? '（预演模式）' : ''}`;
					break;
				}

				default:
					res.code = -1;
					res.msg = `未知的 action: ${action}`;
			}
		} catch (e) {
			console.error('同步 personHKNo 失败:', e);
			res.code = -1;
			res.msg = e.message || '调用失败';
		}

		return res;
	}
};

// ==================== 工具 ====================

function toTimestamp(vk, dateStr, isEnd) {
	if (vk.myfn && typeof vk.myfn.dateToTimestamp === 'function') {
		return vk.myfn.dateToTimestamp(dateStr, isEnd);
	}
	if (vk.pubfn && typeof vk.pubfn.dateToTimestamp === 'function') {
		return vk.pubfn.dateToTimestamp(dateStr, isEnd);
	}
	const d = new Date(String(dateStr).replace(/-/g, '/'));
	if (isEnd) d.setHours(23, 59, 59, 999);
	else d.setHours(0, 0, 0, 0);
	return d.getTime();
}

function sumClockinCount(clockinIdsByPersonNo, personNoList) {
	return personNoList.reduce(
		(sum, pn) => sum + ((clockinIdsByPersonNo[pn] || []).length),
		0
	);
}

// ==================== 核心逻辑 ====================

async function syncPersonHKNo(vk, _, uid, {
	dryRun = false,
	personNames = [],
	beginDate,
	endDate
} = {}) {
	const updated = [];
	const skipped = [];
	let backfilledCount = 0;

	// ========== 1. 查询 hrm-clockin 中 employee_id 为空的记录 ==========
	const whereJson = {
		employee_id: _.in(['', null])
	};

	if (beginDate && endDate) {
		const beginTime = toTimestamp(vk, beginDate, false);
		const endTime = toTimestamp(vk, endDate, true);
		whereJson.clockintime = _.gte(beginTime).lte(endTime);
	}

	const pageSize = 1000;
	const maxPage = 100;
	let pageIndex = 1;
	let allClockins = [];

	while (pageIndex <= maxPage) {
		const selectRes = await vk.baseDao.select({
			dbName: 'hrm-clockin',
			whereJson,
			fieldJson: {
				_id: 1,
				personNo: 1,
				employee_id: 1,
				employee_name: 1,
				clockintime: 1,
				'hik_info.personNo': 1,
				'hik_info.personName': 1
			},
			pageIndex,
			pageSize
		});
		const rows = selectRes.rows || [];
		allClockins = allClockins.concat(rows);
		if (rows.length < pageSize) break;
		pageIndex++;
	}

	if (allClockins.length === 0) {
		return {
			updated: [],
			skipped: [],
			summary: {
				totalUpdated: 0,
				totalSkipped: 0,
				totalClockinBackfilled: 0,
				skipByReason: {},
				dateRange: beginDate && endDate ? `${beginDate} ~ ${endDate}` : '全部'
			}
		};
	}

	// 姓名过滤（可选）
	const nameFilter = personNames && personNames.length > 0 ?
		new Set(personNames.map(n => String(n).trim()).filter(Boolean)) :
		null;

	// ========== 2. 按姓名聚合 personNo，同时收集需要回填的 clockin _id ==========
	const hikByName = {}; // name -> Set(personNo)
	const clockinIdsByPersonNo = {}; // personNo -> [_id...]

	for (const rec of allClockins) {
		const name = ((rec.hik_info && rec.hik_info.personName) || rec.employee_name || '').trim();
		const personNo = ((rec.hik_info && rec.hik_info.personNo) || rec.personNo || '').trim();

		if (!name || !personNo) continue;
		if (nameFilter && !nameFilter.has(name)) continue;

		if (!hikByName[name]) hikByName[name] = new Set();
		hikByName[name].add(personNo);

		if (!clockinIdsByPersonNo[personNo]) clockinIdsByPersonNo[personNo] = [];
		clockinIdsByPersonNo[personNo].push(rec._id);
	}

	const names = Object.keys(hikByName);
	if (names.length === 0) {
		return {
			updated: [],
			skipped: [],
			summary: {
				totalUpdated: 0,
				totalSkipped: 0,
				totalClockinBackfilled: 0,
				skipByReason: {},
				dateRange: beginDate && endDate ? `${beginDate} ~ ${endDate}` : '全部'
			}
		};
	}

	// ========== 3. 查询 hrm-employees（按姓名 in） ==========
	const empRes = await vk.baseDao.select({
		dbName: 'hrm-employees',
		whereJson: {
			employee_name: _.in(names)
		},
		fieldJson: {
			_id: 1,
			employee_id: 1,
			employee_name: 1,
			company_id: 1,
			department_id: 1,
			personHKNo: 1
		},
		pageSize: 10000
	});
	const employees = empRes.rows || [];

	const empByName = {};
	employees.forEach(emp => {
		const name = (emp.employee_name || '').trim();
		if (!name) return;
		if (!empByName[name]) empByName[name] = [];
		empByName[name].push(emp);
	});

	// ========== 4. 匹配 ==========
	const matchedPairs = []; // { name, emp, personNo, clockinIds, matchType }

	for (const name of names) {
		const personNoList = [...hikByName[name]];
		const empList = empByName[name] || [];
		const totalClockinCount = sumClockinCount(clockinIdsByPersonNo, personNoList);

		// 4.1 人事系统未找到同名员工 → 跳过
		if (empList.length === 0) {
			skipped.push({
				personName: name,
				personNo: personNoList.join(','),
				employeeId: '',
				oldPersonHKNo: '',
				clockinCount: totalClockinCount,
				reason: '人事系统未找到同名员工'
			});
			continue;
		}

		const matchedPersonNos = new Set();
		let matchedAnyByPersonHKNo = false;

		// 4.2 优先按 personHKNo 精确匹配
		for (const personNo of personNoList) {
			const matchedEmps = empList.filter(e => (e.personHKNo || '').trim() === personNo);
			const clockinIds = clockinIdsByPersonNo[personNo] || [];

			if (matchedEmps.length === 1) {
				// 唯一命中 → 放行
				matchedPairs.push({
					name,
					emp: matchedEmps[0],
					personNo,
					clockinIds,
					matchType: 'personHKNo'
				});
				matchedPersonNos.add(personNo);
				matchedAnyByPersonHKNo = true;
			} else if (matchedEmps.length > 1) {
				// 多人命中 → 该 personNo 跳过
				skipped.push({
					personName: name,
					personNo,
					employeeId: '',
					oldPersonHKNo: '',
					clockinCount: clockinIds.length,
					reason: `人事系统重名且 personHKNo 匹配到多人（${matchedEmps.length} 人），无法确定`
				});
				matchedPersonNos.add(personNo);
			}
		}

		const unmatchedPersonNos = personNoList.filter(pn => !matchedPersonNos.has(pn));

		// 4.3 若没有任何 personNo 命中 personHKNo，再看唯一姓名/唯一 personNo 情况
		if (matchedPairs.filter(p => p.name === name).length === 0) {
			if (personNoList.length === 1 && empList.length === 1) {
				// 唯一姓名 + 唯一 personNo → 直接匹配
				const personNo = personNoList[0];
				const emp = empList[0];
				const clockinIds = clockinIdsByPersonNo[personNo] || [];
				matchedPairs.push({
					name,
					emp,
					personNo,
					clockinIds,
					matchType: 'uniqueName'
				});
				unmatchedPersonNos.length = 0;
			} else if (personNoList.length > 1 && empList.length === 1) {
				// 多 personNo、1 个员工，且无 personHKNo 匹配 → 无法确定，跳过全部
				skipped.push({
					personName: name,
					personNo: personNoList.join(','),
					employeeId: empList[0].employee_id || '',
					oldPersonHKNo: empList[0].personHKNo || '',
					clockinCount: totalClockinCount,
					reason: `打卡数据存在多个 personNo（${personNoList.length} 个），且员工 personHKNo 未匹配其中任何一个`
				});
				unmatchedPersonNos.length = 0;
			} else if (personNoList.length === 1 && empList.length > 1) {
				// 1 个 personNo、重名多员工，且无 personHKNo 匹配 → 跳过
				const personNo = personNoList[0];
				skipped.push({
					personName: name,
					personNo,
					employeeId: '',
					oldPersonHKNo: '',
					clockinCount: (clockinIdsByPersonNo[personNo] || []).length,
					reason: `人事系统重名（共 ${empList.length} 人），且无员工 personHKNo 与打卡 personNo(${personNo}) 一致`
				});
				unmatchedPersonNos.length = 0;
			} else {
				// 多 personNo + 重名多员工，且无 personHKNo 匹配 → 跳过全部
				skipped.push({
					personName: name,
					personNo: personNoList.join(','),
					employeeId: '',
					oldPersonHKNo: '',
					clockinCount: totalClockinCount,
					reason: `打卡数据存在多个 personNo 且人事系统重名，且无 personHKNo 匹配`
				});
				unmatchedPersonNos.length = 0;
			}
		} else if (unmatchedPersonNos.length > 0) {
			// 4.4 部分 personNo 已通过 personHKNo 匹配，剩余未匹配的 personNo 单独跳过提示
			for (const pn of unmatchedPersonNos) {
				const clockinIds = clockinIdsByPersonNo[pn] || [];
				skipped.push({
					personName: name,
					personNo: pn,
					employeeId: '',
					oldPersonHKNo: '',
					clockinCount: clockinIds.length,
					reason: `同名下存在未匹配的 personNo（已有其他 personNo 匹配到员工 personHKNo）`
				});
			}
		}
	}

	// ========== 5. 执行匹配结果：更新员工 personHKNo + 回填打卡记录 ==========
	const toBackfillClockin = [];

	for (const pair of matchedPairs) {
		const {
			name,
			emp,
			personNo,
			clockinIds,
			matchType
		} = pair;
		const oldPersonHKNo = (emp.personHKNo || '').trim();
		const needUpdateEmp = oldPersonHKNo !== personNo;

		// 5.1 预演模式
		if (dryRun) {
			updated.push({
				personName: name,
				personNo,
				employeeId: emp.employee_id || '',
				employeeDocId: emp._id,
				oldPersonHKNo,
				newPersonHKNo: personNo,
				clockinCount: clockinIds.length,
				matchedByPersonHKNo: matchType === 'personHKNo',
				needUpdateEmp,
				dryRun: true
			});
			backfilledCount += clockinIds.length;
			continue;
		}

		// 5.2 实际执行
		try {
			if (needUpdateEmp) {
				await vk.baseDao.update({
					dbName: 'hrm-employees',
					whereJson: {
						_id: emp._id
					},
					dataJson: {
						personHKNo: personNo,
						update_date: Date.now(),
						update_id: uid
					}
				});
			}

			updated.push({
				personName: name,
				personNo,
				employeeId: emp.employee_id || '',
				employeeDocId: emp._id,
				oldPersonHKNo,
				newPersonHKNo: personNo,
				clockinCount: clockinIds.length,
				matchedByPersonHKNo: matchType === 'personHKNo',
				needUpdateEmp
			});

			if (clockinIds.length > 0) {
				toBackfillClockin.push({
					clockinIds,
					employee_id: emp.employee_id || '',
					employee_name: emp.employee_name || name,
					company_id: emp.company_id || '',
					department_id: emp.department_id || ''
				});
			}
		} catch (e) {
			skipped.push({
				personName: name,
				personNo,
				employeeId: emp.employee_id || '',
				oldPersonHKNo,
				clockinCount: clockinIds.length,
				reason: `更新 hrm-employees 失败: ${e.message}`
			});
		}
	}

	// ========== 6. 批量回填 hrm-clockin ==========
	for (const item of toBackfillClockin) {
		const ids = item.clockinIds;
		for (let i = 0; i < ids.length; i += 100) {
			const batch = ids.slice(i, i + 100);
			try {
				await vk.baseDao.update({
					dbName: 'hrm-clockin',
					whereJson: {
						_id: _.in(batch)
					},
					dataJson: {
						employee_id: item.employee_id,
						employee_name: item.employee_name,
						company_id: item.company_id,
						department_id: item.department_id
					}
				});
				backfilledCount += batch.length;
			} catch (e) {
				console.error(`[hikSyncJobNumber] 回填 hrm-clockin 失败(ids=${batch.length}):`, e.message);
			}
		}
	}

	// ========== 7. 汇总 ==========
	const summary = {
		totalUpdated: updated.length,
		totalSkipped: skipped.length,
		totalClockinBackfilled: backfilledCount,
		skipByReason: {},
		dateRange: beginDate && endDate ? `${beginDate} ~ ${endDate}` : '全部'
	};
	skipped.forEach(s => {
		summary.skipByReason[s.reason] = (summary.skipByReason[s.reason] || 0) + 1;
	});

	console.log(`[hikSyncJobNumber] 更新 ${updated.length} 人，跳过 ${skipped.length} 人，回填打卡 ${backfilledCount} 条`);
	return {
		updated,
		skipped,
		summary
	};
}