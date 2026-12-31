const vk = uniCloud.vk; // 全局vk实例
const db = uniCloud.database(); // 全局数据库引用
const _ = db.command; // 数据库操作符
const $ = _.aggregate; // 聚合查询操作符

const crypto = require('crypto');
const forge = require('node-forge');

// ==================== 配置区 ====================
const HIK_CONFIG = {
	baseUrl: 'https://open-api.hikiot.com',
	// 支持多账号：appKey 与 appSecret 一一对应，下标相同即同一账号
	appKey: [
		'1904368878272925711',
		'2133503136424640529',
	],
	// appSecret：PKCS#8 私钥内容（不带 PEM 头尾）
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

// ==================== 内部方法 ====================

async function getAppAccessToken(account) {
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
 * 拉取单个账号的原始打卡记录（只拉海康原始数据，不做员工匹配）
 */
async function getRawOriginRecords(account, beginDate, endDate, personNos = [], delayMs = 200) {
	if (!beginDate || !endDate) {
		throw new Error('beginDate 和 endDate 不能为空，格式为 "YYYY-MM-DD"');
	}

	const tokenInfo = await getAppAccessToken(account);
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

/**
 * 根据 personNo 匹配 hrm-employees.personHKNo，组装打卡记录
 * 测试阶段只走 personHKNo，不做 jobNumber → employee_id 兜底
 * @returns {Object} { records, unmatchedEmployees }
 */
async function buildClockinRecords(rawRecords) {
	if (!rawRecords || rawRecords.length === 0) {
		return { records: [], unmatchedEmployees: [] };
	}

	// 1. 收集所有 personNo（去重）
	const personNoList = [...new Set(
		rawRecords.map(e => (e.personNo || '').trim()).filter(Boolean)
	)];

	// 2. 批量查询 hrm-employees，按 personHKNo 匹配
	const empByPersonHKNo = {}; // personHKNo -> employee
	if (personNoList.length > 0) {
		const batchSize = 500;
		for (let i = 0; i < personNoList.length; i += batchSize) {
			const batch = personNoList.slice(i, i + batchSize);
			const empRes = await vk.baseDao.select({
				dbName: 'hrm-employees',
				whereJson: {
					personHKNo: _.in(batch)
				},
				fieldJson: {
					employee_id: 1,
					employee_name: 1,
					company_id: 1,
					department_id: 1,
					personHKNo: 1
				},
				pageSize: batchSize
			});
			(empRes.rows || []).forEach(emp => {
				if (emp.personHKNo) empByPersonHKNo[emp.personHKNo] = emp;
			});
		}
	}

	// 3. 未匹配到员工的人员（按 personName + personNo 聚合）
	const unmatchedRecords = rawRecords.filter(e => {
		const personNo = (e.personNo || '').trim();
		return !personNo || !empByPersonHKNo[personNo];
	});

	let unmatchedEmployees = [];
	if (unmatchedRecords.length > 0) {
		const unmatchedMap = {};
		unmatchedRecords.forEach(e => {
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

	// 4. 重新组装记录
	const records = rawRecords.map(e => {
		const personNo = (e.personNo || '').trim();
		const emp = empByPersonHKNo[personNo] || null;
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
			update_id: 'system',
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

	return { records, unmatchedEmployees };
}

/**
 * 批量写入打卡记录到 hrm-clockin（按时间段先删后插）
 */
async function batchAddClockin(items, beginDate, endDate) {
	const dbName = 'hrm-clockin';

	if (!Array.isArray(items) || items.length === 0) {
		return {
			addCount: 0,
			delCount: 0,
			msg: '没有需要新增的数据'
		};
	}
	if (!beginDate || !endDate) {
		throw new Error('beginDate 和 endDate 不能为空，格式为 "YYYY-MM-DD"');
	}

	const beginTime = vk.myfn.dateToTimestamp(beginDate, false);
	const endTime = vk.myfn.dateToTimestamp(endDate, true);

	const delRes = await vk.baseDao.delete({
		dbName,
		whereJson: {
			clockintime: _.gte(beginTime).lte(endTime)
		}
	});
	console.log(`[batchAdd] 删除旧数据 ${delRes} 条`);

	const batchSize = 100;
	let addCount = 0;
	for (let i = 0; i < items.length; i += batchSize) {
		const batch = items.slice(i, i + batchSize);
		await vk.baseDao.adds({
			dbName,
			dataJson: batch
		});
		addCount += batch.length;
	}

	return {
		addCount,
		delCount: delRes,
		msg: `删除旧数据，新增 ${addCount} 条`
	};
}

// ==================== 主函数 ====================

module.exports = async function(event) {
	let {
		triggerTime, // 本轮统一的触发时间戳（毫秒）
	} = event;
	let res = {
		code: 0,
		msg: ''
	};

	console.log('我是timeerHikOpenApi定时任务');
	console.log('timeerHikOpenApi定时任务本轮触发时间：', vk.pubfn.timeFormat(triggerTime));

	try {
		// 0. 获取所有账号
		const accounts = getAccounts();

		// 计算前一天日期
		const yesterday = new Date(triggerTime - 24 * 60 * 60 * 1000);
		const dateStr = vk.pubfn.timeFormat(yesterday, 'yyyy-MM-dd');
		console.log('抓取日期（前一天）：', dateStr);

		// 1. 多账号并发拉取海康原始打卡记录
		const personNos = [];
		const accountResults = await Promise.all(accounts.map(async (account) => {
			try {
				console.log(`[定时任务] 开始处理账号 ${account.index}`);
				const records = await getRawOriginRecords(account, dateStr, dateStr, personNos, 200);
				console.log(`[定时任务][账号${account.index}] 拉取到 ${records.length} 条打卡记录`);
				return {
					index: account.index,
					appKey: account.appKey,
					count: records.length,
					success: true,
					records
				};
			} catch (e) {
				console.error(`[定时任务][账号${account.index}] 拉取失败:`, e);
				return {
					index: account.index,
					appKey: account.appKey,
					count: 0,
					success: false,
					msg: e.message || '拉取失败',
					records: []
				};
			}
		}));

		// 汇总原始记录
		let rawRecords = [];
		for (const r of accountResults) {
			rawRecords = rawRecords.concat(r.records);
		}
		// accountResults 里去掉 records 字段，避免返回过大
		const accountSummary = accountResults.map(({ records, ...rest }) => rest);

		console.log(`拉取完成，共 ${rawRecords.length} 条原始打卡记录`);

		// 2. 按 personNo → personHKNo 匹配员工，组装记录
		const { records, unmatchedEmployees } = await buildClockinRecords(rawRecords);

		// 3. 写入 hrm-clockin（按时间段先删后插）
		if (records.length > 0) {
			const addRes = await batchAddClockin(records, dateStr, dateStr);
			res.addCount = addRes.addCount;
			res.delCount = addRes.delCount;
			res.msg = addRes.msg;
			console.log(`[定时任务] ${addRes.msg}`);
		} else {
			res.msg = '未拉取到打卡记录';
			console.log(res.msg);
		}

		res.rows = records;
		res.total = records.length;
		res.accountResults = accountSummary;
		res.unmatchedEmployees = unmatchedEmployees;
		res.unmatchedCount = unmatchedEmployees.length;
		if (res.unmatchedCount > 0) {
			res.msg += `，有 ${res.unmatchedCount} 位人员未匹配到员工信息`;
		}

		// 若所有账号都失败，整体标记失败
		const allFailed = accountSummary.length > 0 && accountSummary.every(r => !r.success);
		if (allFailed) {
			res.code = -1;
			res.msg = '所有账号拉取打卡记录均失败';
		}
	} catch (e) {
		console.error('海康开放平台调用失败:', e);
		res.code = -1;
		res.msg = e.message || '调用失败';
	}

	return res;
}