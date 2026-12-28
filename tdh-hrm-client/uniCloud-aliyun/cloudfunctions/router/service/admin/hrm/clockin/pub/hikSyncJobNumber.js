/**
 * 海康人员 personNo 同步到 hrm-employees.personHKNo
 *
 * 数据来源：海康原始打卡记录 /attendance/v1/origin-record/page
 * 默认取前一天；可通过 beginDate / endDate 覆盖
 *
 * 匹配规则：打卡记录 personName === hrm-employees.employee_name
 * 重名处理：
 *   1. 打卡数据中同名但出现多个不同 personNo → 跳过
 *   2. hrm-employees 中同名多个员工 → 跳过
 *
 * 优化点：
 *   - 多账号并发拉取打卡记录
 *   - 分页 sleep 降至 30ms
 *   - hrm-employees 批量并发更新（每批 20 条）
 */

const crypto = require('crypto');
const forge = require('node-forge');

// ==================== 配置区 ====================
const HIK_CONFIG = {
	baseUrl: 'https://open-api.hikiot.com',
	appKey: [
		'1904368878272925711',
		'2133503136424640529',
	],
	appSecret: [
		'MIICdgIBADANBgkqhkiG9w0BAQEFAASCAmAwggJcAgEAAoGBAKBosU0QAaiZCTyv8X+h/vcKAdG85yRXnR14LLoxo0JLMBecPHR0JaZozo/B+q1HgWWkzZlaqWtpjzoR5MEFKV7evSoAWTVEbYs9eGmpSxPXyKk7B82t28jqrla5kDfKFIeL0DAjgrfdaiwm6WooOLonf8CiDIJFrnS3aWUcXYGdAgMBAAECgYAr0m4dj3HkjWpomehv5eGxu5ojomfDFexmUJ5nf4gKZGAPEy+w4MooXBmSTHwfOpmvGwbQDmSaY4wtYRYNZUuXnrowX4zLnPKD5R+BVI3pKaCIBppf9TadbXACZOJHBJZnglmrUgHVIsq3RNTvBlGpD0nvvHZCFsod1NDt+evwQQJBAPQ5ywOo8yH/U11/ZNtJSTyIJHwM6VX9cE/CMIhTwH8xoSbUgynkBWuINNFvWAx7+LvY9hkreM7UyWlY9igdvHMCQQCoJHEmXb1OJ0knEsc0vPZscXPxgVF5oiPtxqHj19z/4n+Mi2FP6LfejaIBzJqGy2f0pTQjN4jvPZP8LiJjStWvAkBL6NKzFoZLoOK2guxERGkhCWfdrt2vvpB0GfWfyfhhEHn4acFC+f69R56zIhqJ9tZ+/JaxiBOKphTcS6xnF6cFAkBnHKH/AzFaQiFMQunC37bG3fRaQBG048fgwxT4YqJ2kXHiwH7WwEIxyu106QJCc262yrDkf+QLwtmDps8T0QqlAkEAkS529N6XND4umiKl4begOZNjC4Qf/0ACEuedDkzQ6MeYyhg3g9ZnHRzLuuMd8fvxEqgzVpGDs5Szgf35HYL5vA==',
		'MIICdwIBADANBgkqhkiG9w0BAQEFAASCAmEwggJdAgEAAoGBALXIWEtcPvLkS/JSce394uVDAae95M3KBo9i+OSqxa7ty3kWwRoTDCQl+/qKcLWaelwyfnmRxQdjNQG90nW5TC7PqxJ9OZS1wvMIhuZpXdxA1DOvYX/F9iqeMcV6INs/3SwAr3lI8aKHYsZaCtWn+csZZlQfBIQZ5GuLPSKyALTnAgMBAAECgYEAhEEzw/hkMBFbE/1ZuH4r0wMSNDlbO0HNzgqC7NM2KhQGIp4kddT/01jzYA/S+r1eYq+2BrrAb6SFDzRM56uduYBcr+70rlDLF2BiS0RcN/jU7V8l4KPtSmgHLoDf/zT/SDXyW9u/axZtvPGxzHJw1+aGnRc0BxMLxnptKq/Ei1ECQQD2bGiGn3HlsM3qk5rxbM9RJCusRBR23jbJXci/lLq8hvcMP2Bpk5uetYB6oRAQs5fSm+A6M0pkmh9ZNCePDWdZAkEAvNjYJkPRHuQl0Vo3Hy8ONV4DXLjxzyfajAVlObyU+O0g9ZryxJ9sJzoQB6fDAHOgLf0URyvwVbY6ZsV967O2PwJACKq9bmazOdHjHCn+3BjoncD47EEkux2Lrb9nrR1NCA5zJ/IesPfpFEbr8uQxTXUTlOu4kjN1nV4yVg/YiFZ/WQJAHNyHLFHxA+eaYASJqBpo8X8MxH7/dcmBfSTV85z+p4yWHPMxZxt2TAhzqrfY9Zi2QlELaFUuxeqzwkEsnXk5wQJBANersO8GSlkKOoTg3zzffQRltAxWcQWfJP346/kmeqkjThgeR5L4Tu+ZDx2v3q2hhUysQxtNChVbPxIVEeuRzww=',
	],
	accountLabels: ['盛世考勤', '账号2'],
	userAccessToken: '', // 打卡接口一般只需要 App-Access-Token
	enableSecret: true,
	tokenExpireBuffer: 300
};

// ==================== 通用工具 ====================

function getAccounts() {
	const keys = Array.isArray(HIK_CONFIG.appKey) ? HIK_CONFIG.appKey : [HIK_CONFIG.appKey];
	const secrets = Array.isArray(HIK_CONFIG.appSecret) ? HIK_CONFIG.appSecret : [HIK_CONFIG.appSecret];
	if (keys.length !== secrets.length) {
		throw new Error(`appKey(${keys.length}) 与 appSecret(${secrets.length}) 数量不一致`);
	}
	if (keys.length === 0) throw new Error('未配置任何海康账号');
	return keys.map((k, i) => ({
		index: i,
		appKey: k,
		appSecret: secrets[i],
		label: (HIK_CONFIG.accountLabels && HIK_CONFIG.accountLabels[i]) || `账号${i + 1}`
	}));
}

function getPrivateKeyPem(appSecret) {
	const raw = String(appSecret).replace(/\s/g, '');
	if (raw.includes('BEGIN')) return raw;
	return `-----BEGIN PRIVATE KEY-----\n${raw}\n-----END PRIVATE KEY-----`;
}

function encryptByPrivateKey(data, privateKeyPem) {
	const chunkSize = 117;
	const encryptedChunks = [];
	for (let i = 0; i < data.length; i += chunkSize) {
		const chunk = data.slice(i, i + chunkSize);
		encryptedChunks.push(crypto.privateEncrypt(privateKeyPem, Buffer.from(chunk)));
	}
	return Buffer.concat(encryptedChunks).toString('base64');
}

function decryptByPrivateKey(data, privateKeyPem) {
	const decodedData = Buffer.from(data, 'base64');
	const key = forge.pki.privateKeyFromPem(privateKeyPem);
	const chunkSize = 128;
	const decryptedChunks = [];
	for (let i = 0; i < decodedData.length; i += chunkSize) {
		const chunk = decodedData.slice(i, i + chunkSize);
		const decryptedChunk = key.decrypt(chunk, 'RSAES-PKCS1-V1_5', {
			padding: forge.pki.rsa.PKCS1_PADDING,
			passphrase: ''
		});
		decryptedChunks.push(Buffer.from(decryptedChunk, 'binary'));
	}
	const result = Buffer.concat(decryptedChunks).toString('utf-8');
	try {
		return decodeURIComponent(result);
	} catch (e) {
		return result;
	}
}

// 获取前一天日期字符串 YYYY-MM-DD（北京时间）
function getYesterdayStr() {
	const now = new Date(Date.now() + 8 * 3600 * 1000);
	now.setUTCDate(now.getUTCDate() - 1);
	return now.toISOString().slice(0, 10);
}

// ==================== 主函数 ====================

module.exports = {
	main: async (event) => {
		const { data = {}, util } = event;
		const { vk, _ } = util;
		const { uid } = data;

		let res = { code: 0, msg: 'ok' };

		try {
			const action = data.action || 'syncPersonHKNo';
			const dryRun = data.dryRun === true;

			switch (action) {
				// 兼容旧前端：返回账号列表（打卡接口不需要 User-Token，统一标记已授权）
				case 'getAccountTokenStatus': {
					const accounts = getAccounts();
					res.rows = accounts.map(a => ({
						appKey: a.appKey,
						index: a.index,
						label: a.label,
						hasToken: true
					}));
					res.msg = 'ok';
					break;
				}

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
					res.msg = `更新成功 ${result.updated.length} 人，跳过 ${result.skipped.length} 人${dryRun ? '（预演模式）' : ''}`;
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

// ==================== 内部方法 ====================

async function getAppAccessToken(vk, account) {
	const cacheKey = `hik_app_access_token_${account.appKey}`;
	const now = Math.floor(Date.now() / 1000);

	try {
		const cacheRes = await vk.baseDao.findById({
			dbName: 'hrm-attendance-hik-token',
			id: cacheKey
		});
		const cache = cacheRes && (cacheRes.data || cacheRes.rows || cacheRes);
		if (cache && cache.expires_at > now + HIK_CONFIG.tokenExpireBuffer) {
			return {
				appAccessToken: cache.app_access_token,
				refreshAppToken: cache.refresh_app_token,
				expiresIn: cache.expires_at - now
			};
		}
	} catch (e) { /* 忽略缓存错误 */ }

	const resp = await vk.request({
		method: 'POST',
		url: `${HIK_CONFIG.baseUrl}/auth/exchangeAppToken`,
		data: { appKey: account.appKey, appSecret: account.appSecret },
		contentType: 'json',
		dataType: 'json'
	});

	if (resp.code !== 0 || !resp.data || !resp.data.appAccessToken) {
		throw new Error(`获取 Token 失败(账号${account.appKey}): ${resp.msg || JSON.stringify(resp)}`);
	}

	const tokenData = resp.data;
	const expiresAt = now + (tokenData.expiresIn || 604800);

	try {
		await vk.baseDao.updateAndReturn({
			dbName: 'hrm-attendance-hik-token',
			whereJson: { _id: cacheKey },
			dataJson: {
				app_access_token: tokenData.appAccessToken,
				refresh_app_token: tokenData.refreshAppToken,
				expires_at: expiresAt,
				update_time: now,
				account_index: account.index,
				app_key: account.appKey
			},
			addDataJson: { _id: cacheKey }
		});
	} catch (e) {
		console.log('[getAppAccessToken] 缓存写入失败(可忽略):', e.message);
	}

	return tokenData;
}

/**
 * 拉取单个账号的原始打卡记录（自动分页）
 */
async function getOriginRecordsByAccount(vk, account, { beginDate, endDate, personNos = [], delayMs = 30 }) {
	const tokenInfo = await getAppAccessToken(vk, account);
	const appAccessToken = tokenInfo.appAccessToken;
	const privateKeyPem = getPrivateKeyPem(account.appSecret);

	const url = `${HIK_CONFIG.baseUrl}/attendance/v1/origin-record/page`;
	const size = 100;
	const maxPage = 300;

	let allRecords = [];
	let page = 1;
	let hasMore = true;

	while (hasMore && page <= maxPage) {
		const bodyParams = {
			beginDate,
			endDate,
			containsDeletedPerson: true,
			page,
			size
		};
		if (personNos && personNos.length > 0) {
			bodyParams.personNos = personNos;
		}

		let requestBody = JSON.stringify(bodyParams);
		if (HIK_CONFIG.enableSecret) {
			requestBody = { bodySecret: encryptByPrivateKey(requestBody, privateKeyPem) };
		}

		const headers = { 'App-Access-Token': appAccessToken };
		if (HIK_CONFIG.userAccessToken) {
			headers['User-Access-Token'] = HIK_CONFIG.userAccessToken;
		}

		const resp = await vk.request({
			method: 'POST',
			url,
			header: headers,
			data: requestBody,
			contentType: 'json',
			dataType: 'json'
		});

		if (resp.code !== 0) {
			throw new Error(`拉取打卡记录失败(账号${account.appKey}): ${resp.msg || JSON.stringify(resp)}`);
		}

		let pageData = resp.data;
		if (typeof pageData === 'string' && HIK_CONFIG.enableSecret) {
			pageData = JSON.parse(decryptByPrivateKey(pageData, privateKeyPem));
		} else if (pageData && pageData.bodySecret && HIK_CONFIG.enableSecret) {
			pageData = JSON.parse(decryptByPrivateKey(pageData.bodySecret, privateKeyPem));
		}

		let records = [];
		if (Array.isArray(pageData)) records = pageData;
		else if (pageData && Array.isArray(pageData.data)) records = pageData.data;
		else if (pageData && Array.isArray(pageData.rows)) records = pageData.rows;
		else if (pageData && Array.isArray(pageData.list)) records = pageData.list;

		allRecords = allRecords.concat(records);

		if (records.length < size) {
			hasMore = false;
		} else {
			page++;
			if (delayMs > 0) {
				await new Promise(r => setTimeout(r, delayMs));
			}
		}
	}

	if (page > maxPage) {
		console.warn(`[hik] 账号${account.appKey} 达到最大页数 ${maxPage}，已停止`);
	}

	return allRecords;
}

/**
 * 核心逻辑：打卡记录 personName → hrm-employees.personHKNo
 */
async function syncPersonHKNo(vk, _, uid, { dryRun = false, personNames = [], beginDate, endDate } = {}) {
	const dateStr = getYesterdayStr();
	const begin = beginDate || dateStr;
	const end = endDate || dateStr;

	const accounts = getAccounts();
	const updated = [];
	const skipped = [];

	// ========== 1. 多账号并发拉取打卡记录 ==========
	const accountResults = await Promise.all(accounts.map(async (account) => {
		try {
			const records = await getOriginRecordsByAccount(vk, account, {
				beginDate: begin,
				endDate: end,
				delayMs: 30
			});
			return { account, records, error: null };
		} catch (e) {
			return { account, records: [], error: e };
		}
	}));

	let allRecords = [];
	for (const r of accountResults) {
		if (r.error) {
			skipped.push({
				accountIndex: r.account.appKey,
				personName: '(账号级)',
				personNo: '-',
				employeeId: '',
				oldPersonHKNo: '',
				reason: `拉取打卡记录失败: ${r.error.message}`
			});
		} else {
			allRecords = allRecords.concat(
				r.records.map(x => ({ ...x, _accountIndex: r.account.appKey }))
			);
		}
	}

	if (allRecords.length === 0) {
		return {
			updated: [],
			skipped,
			summary: {
				totalUpdated: 0,
				totalSkipped: skipped.length,
				skipByReason: {},
				dateRange: `${begin} ~ ${end}`
			}
		};
	}

	// 姓名过滤（可选）
	const nameFilter = personNames && personNames.length > 0
		? new Set(personNames.map(n => String(n).trim()).filter(Boolean))
		: null;

	// ========== 2. 按姓名聚合 personNo ==========
	const hikByName = {};           // name -> Set(personNo)
	const nameFirstAccount = {};    // name -> 首次出现的账号 appKey

	for (const r of allRecords) {
		const name = (r.personName || '').trim();
		const personNo = (r.personNo || '').trim();
		if (!name || !personNo) continue;
		if (nameFilter && !nameFilter.has(name)) continue;

		if (!hikByName[name]) hikByName[name] = new Set();
		hikByName[name].add(personNo);
		if (!nameFirstAccount[name]) nameFirstAccount[name] = r._accountIndex || '';
	}

	const names = Object.keys(hikByName);
	if (names.length === 0) {
		return {
			updated: [],
			skipped,
			summary: {
				totalUpdated: 0,
				totalSkipped: skipped.length,
				skipByReason: {},
				dateRange: `${begin} ~ ${end}`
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

	// ========== 4. 匹配，收集待更新列表 ==========
	const toUpdate = [];

	for (const name of names) {
		const personNoList = [...hikByName[name]];
		const acc = nameFirstAccount[name] || '';

		// 4.1 打卡数据同名不同 personNo → 跳过
		if (personNoList.length > 1) {
			skipped.push({
				accountIndex: acc,
				personName: name,
				personNo: personNoList.join(','),
				employeeId: '',
				oldPersonHKNo: '',
				reason: `打卡数据中存在同名但不同 personNo（共 ${personNoList.length} 个），无法确定匹配对象`
			});
			continue;
		}

		const personNo = personNoList[0];
		const empList = empByName[name] || [];

		// 4.2 人事系统未找到 / 重名 → 跳过
		if (empList.length === 0) {
			skipped.push({
				accountIndex: acc,
				personName: name,
				personNo,
				employeeId: '',
				oldPersonHKNo: '',
				reason: '人事系统未找到同名员工'
			});
			continue;
		}
		if (empList.length > 1) {
			skipped.push({
				accountIndex: acc,
				personName: name,
				personNo,
				employeeId: '',
				oldPersonHKNo: '',
				reason: `人事系统存在重名（共 ${empList.length} 人），无法确定匹配对象`
			});
			continue;
		}

		const emp = empList[0];
		const oldPersonHKNo = emp.personHKNo || '';

		// 4.3 已一致 → 无需更新
		if (oldPersonHKNo === personNo) continue;

		// 4.4 预演模式
		if (dryRun) {
			updated.push({
				accountIndex: acc,
				personName: name,
				personNo,
				employeeId: emp.employee_id || '',
				employeeDocId: emp._id,
				oldPersonHKNo,
				newPersonHKNo: personNo,
				dryRun: true
			});
			continue;
		}

		toUpdate.push({
			accountIndex: acc,
			personName: name,
			personNo,
			employeeId: emp.employee_id || '',
			employeeDocId: emp._id,
			oldPersonHKNo
		});
	}

	// ========== 5. 批量并发更新 hrm-employees ==========
	const updateBatchSize = 20;

	for (let i = 0; i < toUpdate.length; i += updateBatchSize) {
		const batch = toUpdate.slice(i, i + updateBatchSize);

		await Promise.all(batch.map(async (u) => {
			try {
				await vk.baseDao.update({
					dbName: 'hrm-employees',
					whereJson: { _id: u.employeeDocId },
					dataJson: {
						personHKNo: u.personNo,
						update_date: Date.now(),
						update_id: uid
					}
				});
				updated.push({
					accountIndex: u.accountIndex,
					personName: u.personName,
					personNo: u.personNo,
					employeeId: u.employeeId,
					employeeDocId: u.employeeDocId,
					oldPersonHKNo: u.oldPersonHKNo,
					newPersonHKNo: u.personNo
				});
			} catch (e) {
				skipped.push({
					accountIndex: u.accountIndex,
					personName: u.personName,
					personNo: u.personNo,
					employeeId: u.employeeId,
					oldPersonHKNo: u.oldPersonHKNo,
					reason: `更新 hrm-employees 失败: ${e.message}`
				});
			}
		}));
	}

	// ========== 6. 汇总 ==========
	const summary = {
		totalUpdated: updated.length,
		totalSkipped: skipped.length,
		skipByReason: {},
		dateRange: `${begin} ~ ${end}`
	};

	skipped.forEach(s => {
		summary.skipByReason[s.reason] = (summary.skipByReason[s.reason] || 0) + 1;
	});

	console.log(`[hikSyncJobNumber] 日期 ${begin}~${end}，更新 ${updated.length} 人，跳过 ${skipped.length} 人`);

	return { updated, skipped, summary };
}