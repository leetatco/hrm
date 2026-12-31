/**
 * 海康互联开放平台公共云函数
 *
 * 调用方式：
 *
 * 1. 拉取原始打卡记录（自动分页）
 * vk.callFunction({
 *   url: 'admin/hrm/clockin/pub/hikOpenApi',
 *   data: {
 *     action: 'getOriginRecords',
 *     beginDate: '2024-08-24',
 *     endDate: '2024-08-26'
 *   }
 * })
 *
 * 2. 仅获取 Token（调试用，可传 accountIndex 指定账号，默认 0）
 * vk.callFunction({
 *   url: 'admin/hrm/clockin/pub/hikOpenApi',
 *   data: { action: 'getToken', accountIndex: 0 }
 * })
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
	userAccessToken: '',
	enableSecret: true,
	tokenExpireBuffer: 300
};

function getAccounts() {
	const keys = Array.isArray(HIK_CONFIG.appKey) ? HIK_CONFIG.appKey : [HIK_CONFIG.appKey];
	const secrets = Array.isArray(HIK_CONFIG.appSecret) ? HIK_CONFIG.appSecret : [HIK_CONFIG.appSecret];
	if (keys.length !== secrets.length) {
		throw new Error(`appKey(${keys.length}) 与 appSecret(${secrets.length}) 数量不一致`);
	}
	if (keys.length === 0) {
		throw new Error('未配置任何海康账号');
	}
	return keys.map((k, i) => ({
		index: i,
		appKey: k,
		appSecret: secrets[i]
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
		const encryptedChunk = crypto.privateEncrypt(privateKeyPem, Buffer.from(chunk));
		encryptedChunks.push(encryptedChunk);
	}
	return Buffer.concat(encryptedChunks).toString('base64');
}

function decryptByPrivateKey(data, privateKeyPem) {
	const decodedData = Buffer.from(data, 'base64');
	const pki = forge.pki;
	const key = pki.privateKeyFromPem(privateKeyPem);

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

// ==================== 主函数 ====================

module.exports = {
	main: async (event) => {
		const { data = {}, util } = event;
		const { vk, pubFun, _ } = util;

		let { uid } = data;

		let res = {
			code: 0,
			msg: 'ok'
		};

		try {
			const action = data.action || 'getOriginRecords';

			switch (action) {
				case 'getToken': {
					const accounts = getAccounts();
					const accountIndex = data.accountIndex || 0;
					const account = accounts[accountIndex];
					if (!account) {
						throw new Error(`账号下标 ${accountIndex} 不存在，共 ${accounts.length} 个账号`);
					}
					const tokenInfo = await getAppAccessToken(vk, account);
					res.rows = tokenInfo;
					break;
				}

				case 'getOriginRecords': {
					const result = await getOriginRecords(_, vk, uid, {
						beginDate: data.beginDate,
						endDate: data.endDate,
						personNos: data.personNos || []
					});
					res.rows = result.records;
					res.total = result.records.length;
					res.unmatchedEmployees = result.unmatchedEmployees;
					res.unmatchedCount = result.unmatchedEmployees.length;
					res.accountResults = result.accountResults;
					if (res.unmatchedCount > 0) {
						res.msg = `拉取 ${result.records.length} 条记录，但有 ${res.unmatchedCount} 位人员未匹配到员工信息`;
					}
					break;
				}

				default:
					res.code = -1;
					res.msg = `未知的 action: ${action}`;
			}
		} catch (e) {
			console.error('海康开放平台调用失败:', e);
			res.code = -1;
			res.msg = e.message || '调用失败';
		}

		return res;
	}
};

// ==================== 内部方法 ====================

async function getAppAccessToken(vk, account) {
	const cacheKey = `hik_app_access_token_${account.index}`;
	const now = Math.floor(Date.now() / 1000);

	try {
		const cacheRes = await vk.baseDao.findById({
			dbName: 'hrm-attendance-hik-token',
			id: cacheKey
		});
		const cache = cacheRes && (cacheRes.data || cacheRes.rows || cacheRes);
		if (cache && cache.expires_at > now + HIK_CONFIG.tokenExpireBuffer) {
			console.log(`[hikOpenApi] 使用缓存的 Token(账号${account.index})`);
			return {
				appAccessToken: cache.app_access_token,
				refreshAppToken: cache.refresh_app_token,
				expiresIn: cache.expires_at - now
			};
		}
	} catch (e) { /* 忽略 */ }

	const resp = await vk.request({
		method: 'POST',
		url: `${HIK_CONFIG.baseUrl}/auth/exchangeAppToken`,
		data: {
			appKey: account.appKey,
			appSecret: account.appSecret
		},
		contentType: 'json',
		dataType: 'json'
	});

	if (resp.code !== 0 || !resp.data || !resp.data.appAccessToken) {
		throw new Error(`获取 Token 失败(账号${account.index}): ${resp.msg || JSON.stringify(resp)}`);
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
		console.log('[hikOpenApi] Token 缓存写入失败(可忽略):', e.message);
	}

	return tokenData;
}

/**
 * 拉取原始打卡记录（自动分页，多账号并发）
 * 员工匹配：仅 personNo → hrm-employees.personHKNo
 */
async function getOriginRecords(_, vk, uid, {
	beginDate,
	endDate,
	personNos = []
}) {
	if (!beginDate || !endDate) {
		throw new Error('beginDate 和 endDate 不能为空，格式为 "YYYY-MM-DD"');
	}

	const accounts = getAccounts();

	// ========== 1. 多账号并发拉取打卡记录 ==========
	const results = await Promise.all(accounts.map(async (account) => {
		try {
			console.log(`[hikOpenApi] 开始处理账号 ${account.index}`);
			const records = await getOriginRecordsByAccount(_, vk, account, {
				beginDate,
				endDate,
				personNos,
				delayMs: 200
			});
			console.log(`[hikOpenApi][账号${account.index}] 拉取到 ${records.length} 条打卡记录`);
			return { account, records, success: true };
		} catch (e) {
			console.error(`[hikOpenApi][账号${account.index}] 拉取失败:`, e);
			return { account, records: [], success: false, msg: e.message || '拉取失败' };
		}
	}));

	let allRecords = [];
	const accountResults = [];
	for (const r of results) {
		allRecords = allRecords.concat(r.records);
		accountResults.push({
			index: r.account.index,
			appKey: r.account.appKey,
			count: r.records.length,
			success: r.success,
			...(r.success ? {} : { msg: r.msg })
		});
	}

	const allFailed = accountResults.length > 0 && accountResults.every(r => !r.success);
	if (allFailed) {
		throw new Error('所有账号拉取打卡记录均失败');
	}

	// ========== 2. 批量查询员工：personNo → personHKNo ==========
	const personNoList = [...new Set(
		allRecords.map(e => (e.personNo || '').trim()).filter(Boolean)
	)];

	const empByPersonHKNo = {}; // personHKNo -> employee
	const fieldJson = {
		employee_id: 1,
		employee_name: 1,
		company_id: 1,
		department_id: 1,
		personHKNo: 1
	};
	const batchSize = 500;

	if (personNoList.length > 0) {
		for (let i = 0; i < personNoList.length; i += batchSize) {
			const batch = personNoList.slice(i, i + batchSize);
			const empRes = await vk.baseDao.select({
				dbName: 'hrm-employees',
				whereJson: { personHKNo: _.in(batch) },
				fieldJson,
				pageSize: batchSize
			});
			(empRes.rows || []).forEach(emp => {
				if (emp.personHKNo) empByPersonHKNo[emp.personHKNo] = emp;
			});
		}
	}

	function resolveEmployee(e) {
		const personNo = (e.personNo || '').trim();
		if (personNo && empByPersonHKNo[personNo]) return empByPersonHKNo[personNo];
		return null;
	}

	// ========== 3. 未匹配员工的人员 ==========
	const unmatchedRecords = allRecords.filter((e) => !resolveEmployee(e));

	let unmatchedEmployees = [];
	if (unmatchedRecords.length > 0) {
		const unmatchedMap = {};
		unmatchedRecords.forEach((e) => {
			const name = e.personName || '(无姓名)';
			const personNo = (e.personNo || '').trim() || '(无personNo)';
			const key = `${name}__${personNo}`;
			if (!unmatchedMap[key]) {
				unmatchedMap[key] = {
					personName: name,
					personNo,
					count: 0
				};
			}
			unmatchedMap[key].count++;
		});
		unmatchedEmployees = Object.values(unmatchedMap);
		console.warn(`[hikOpenApi] ⚠️ 有 ${unmatchedEmployees.length} 位人员未匹配到员工信息：`);
		unmatchedEmployees.forEach((u, idx) => {
			console.warn(`  ${idx + 1}. 姓名：${u.personName}，personNo：${u.personNo}，打卡记录数：${u.count}`);
		});
	}

	// ========== 4. 重新组装记录 ==========
	allRecords = allRecords.map((e) => {
		const emp = resolveEmployee(e);
		return {
			// ========== 主表字段 ==========
			employee_id: (emp && emp.employee_id) || '',
			employee_name: (emp && emp.employee_name) || e.personName || '',
			personNo: e.personNo || '',
			company_id: (emp && emp.company_id) || '',
			department_id: (emp && emp.department_id) || '',
			position: e.deviceName || '',
			type: '公司卡',
			remark: e.remark || '',
			img: e.photo || '',
			clockintime: vk.myfn.clockTimeToTimestamp(e.clockTime),
			update_id: uid,
			update_date: new Date().getTime(),
			// ========== 海康原始数据 ==========
			hik_info: {
				personNo: e.personNo || '',
				jobNumber: e.jobNumber || '',
				personName: e.personName || '',
				departmentNo: e.departmentNo || '',
				departmentName: e.departmentName || '',
				attendanceName: e.attendanceName || '',
				attendanceDate: e.attendanceDate || '',
				workday: e.workday || '',
				shiftId: e.shiftId || 0,
				shiftInfo: e.shiftInfo || '',
				clockTime: e.clockTime,
				deviceSerial: e.deviceSerial || '',
				deviceName: e.deviceName || '',
				wayOfClock: e.wayOfClock || '',
				clockStatusDesc: e.clockStatusDesc || '',
				isFillRecord: e.isFillRecord || 0,
				photo: e.photo || '',
				teamNo: e.teamNo || '',
				address: e.address || ''
			}
		};
	});

	console.log(`[hikOpenApi] 共拉取 ${allRecords.length} 条原始打卡记录`);
	return {
		records: allRecords,
		unmatchedEmployees,
		accountResults
	};
}

/**
 * 拉取单个账号的原始打卡记录（自动分页，取全量数据）
 */
async function getOriginRecordsByAccount(_, vk, account, {
	beginDate,
	endDate,
	personNos = [],
	delayMs = 200
}) {
	const tokenInfo = await getAppAccessToken(vk, account);
	const appAccessToken = tokenInfo.appAccessToken;
	const privateKeyPem = getPrivateKeyPem(account.appSecret);

	const url = `${HIK_CONFIG.baseUrl}/attendance/v1/origin-record/page`;
	const size = 100;
	const maxPage = 500;

	let allRecords = [];
	let page = 1;
	let hasMore = true;

	while (hasMore && page <= maxPage) {
		console.log(`[hikOpenApi][账号${account.index}] 拉取第 ${page} 页...`);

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
			const encryptBody = encryptByPrivateKey(requestBody, privateKeyPem);
			requestBody = { bodySecret: encryptBody };
		} else {
			requestBody = bodyParams;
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
			throw new Error(`拉取打卡记录失败(账号${account.index}): ${resp.msg || JSON.stringify(resp)}`);
		}

		let pageData = resp.data;
		if (typeof pageData === 'string' && HIK_CONFIG.enableSecret) {
			const decrypted = decryptByPrivateKey(pageData, privateKeyPem);
			pageData = JSON.parse(decrypted);
		} else if (pageData && pageData.bodySecret && HIK_CONFIG.enableSecret) {
			const decrypted = decryptByPrivateKey(pageData.bodySecret, privateKeyPem);
			pageData = JSON.parse(decrypted);
		}

		let records = [];
		if (Array.isArray(pageData)) records = pageData;
		else if (pageData && Array.isArray(pageData.data)) records = pageData.data;
		else if (pageData && Array.isArray(pageData.rows)) records = pageData.rows;
		else if (pageData && Array.isArray(pageData.list)) records = pageData.list;

		console.log(`[hikOpenApi][账号${account.index}] 第 ${page} 页取到 ${records.length} 条`);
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
		console.warn(`[hikOpenApi][账号${account.index}] 已达到最大页数限制 ${maxPage}，停止拉取`);
	}

	return allRecords;
}