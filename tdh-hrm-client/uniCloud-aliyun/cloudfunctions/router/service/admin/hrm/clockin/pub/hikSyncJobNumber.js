/**
 * 海康人员工号自动同步云函数
 * 同时支持：
 * 1. 普通云函数调用（vk.callFunction）：syncJobNumber / exchangeUserToken / checkUserToken
 * 2. URL 化回调：海康授权重定向到本云函数，收到 authCode 后立即换取 User-Access-Token
 *
 * URL 化配置：uniCloud 控制台 → 云函数 → 详情 → 访问路径填 /hikCallback
 * 海康重定向URL填：https://${云函数Url化域名}/hikCallback （需审核通过）
 */

const crypto = require('crypto');
const forge = require('node-forge');
const vk = uniCloud.vk; // 若你项目 vk 初始化方式不同，请按项目实际引入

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
	accountLabels: ['天地和考勤', '盛世考勤'],
	enableSecret: true,
	tokenExpireBuffer: 300,
	// 前端拼授权链接时用的重定向URL（必须与海康后台审核通过的完全一致）
	redirectUrl: 'https://hrm.cntdh.net/api/hik/callback'
};

// ==================== 通用工具 ====================

function getAccounts() {
	const keys = Array.isArray(HIK_CONFIG.appKey) ? HIK_CONFIG.appKey : [HIK_CONFIG.appKey];
	const secrets = Array.isArray(HIK_CONFIG.appSecret) ? HIK_CONFIG.appSecret : [HIK_CONFIG.appSecret];
	if (keys.length !== secrets.length) throw new Error(`appKey(${keys.length}) 与 appSecret(${secrets.length}) 数量不一致`);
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

// ==================== 主函数 ====================

module.exports = {
	main: async (event) => {
		// ===== 1. URL 化回调（海康授权重定向） =====
		if (event.httpMethod) {
			return await handleHikCallback(event);
		}

		// ===== 2. 普通云函数调用 =====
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
			const action = data.action || 'syncJobNumber';
			const dryRun = data.dryRun === true;

			switch (action) {
				case 'exchangeUserToken': {
					const authCode = data.authCode;
					if (!authCode) throw new Error('authCode 不能为空');
					const result = await exchangeUserToken(vk, authCode, data.appKey);
					res.rows = result;
					res.msg = '用户授权凭证获取成功';
					break;
				}
				case 'syncJobNumber': {
					const result = await syncJobNumber(vk, uid, {
						dryRun,
						personNames: data.personNames || []
					});
					res.rows = {
						updated: result.updated,
						skipped: result.skipped,
						summary: result.summary
					};
					res.msg =
						`更新成功 ${result.updated.length} 人，跳过 ${result.skipped.length} 人${dryRun ? '（预演模式）' : ''}`;
					break;
				}
				case 'getAccountTokenStatus': {
					const accounts = getAccounts();
					const list = [];
					for (const account of accounts) {
						const token = await getCachedUserToken(vk, account);
						list.push({
							appKey: account.appKey,
							index: account.index,
							label: account.label,
							hasToken: !!token
						});
					}
					res.rows = list;
					res.msg = 'ok';
					break;
				}
				default:
					res.code = -1;
					res.msg = `未知的 action: ${action}`;
			}
		} catch (e) {
			console.error('海康工号同步失败:', e);
			res.code = -1;
			res.msg = e.message || '调用失败';
		}
		return res;
	}
};

// ==================== URL 化回调处理 ====================

async function handleHikCallback(event) {
	const q = event.queryStringParameters || {};
	const authCode = q.authCode || q.code || '';
	const state = q.state || '';

	const html = (msg, ok) => ({
		mpserverlessComposedResponse: true,
		statusCode: ok ? 200 : 400,
		headers: {
			'content-type': 'text/html; charset=utf-8'
		},
		body: `<html><head><meta charset="utf-8"><title>海康授权</title></head><body style="font-family:sans-serif;padding:40px;"><h3>${msg}</h3></body></html>`
	});

	if (!authCode) return html('缺少 authCode，授权失败', false);

	try {
		await exchangeUserToken(vk, authCode, state);
		return html('授权成功，User-Access-Token 已缓存，可关闭此页面', true);
	} catch (e) {
		return html(`授权失败：${e.message}`, false);
	}
}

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
	} catch (e) {
		/* 忽略 */ }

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
		throw new Error(`获取 Token 失败(账号${account.appKey}): ${resp.msg || JSON.stringify(resp)}`);
	}

	const tokenData = resp.data;
	const expiresAt = now + (tokenData.expiresIn || 604800);

	try {
		await vk.baseDao.updateAndReturn({
			dbName: 'hrm-attendance-hik-token',
			whereJson: {
				_id: cacheKey
			},
			dataJson: {
				app_access_token: tokenData.appAccessToken,
				refresh_app_token: tokenData.refreshAppToken,
				expires_at: expiresAt,
				update_time: now,
				account_index: account.index,
				app_key: account.appKey
			},
			addDataJson: {
				_id: cacheKey
			}
		});
	} catch (e) {
		console.log('[getAppAccessToken] 缓存写入失败(可忽略):', e.message);
	}

	return tokenData;
}

async function exchangeUserToken(vk, authCode, appKey) {
	const accounts = getAccounts();
	const account = accounts.find(a => String(a.appKey) === String(appKey)) || accounts[0];
	if (!account) throw new Error(`未找到 appKey=${appKey} 对应的账号`);

	const tokenInfo = await getAppAccessToken(vk, account);
	const privateKeyPem = getPrivateKeyPem(account.appSecret);

	const rawQuery = `authCode=${encodeURIComponent(authCode)}`;
	let finalUrl;
	if (HIK_CONFIG.enableSecret) {
		const encryptParam = encryptByPrivateKey(rawQuery, privateKeyPem);
		finalUrl = `${HIK_CONFIG.baseUrl}/auth/third/code2Token?querySecret=${encodeURIComponent(encryptParam)}`;
	} else {
		finalUrl = `${HIK_CONFIG.baseUrl}/auth/third/code2Token?${rawQuery}`;
	}

	const resp = await vk.request({
		method: 'GET',
		url: finalUrl,
		header: {
			'Content-Type': 'application/json',
			'App-Access-Token': tokenInfo.appAccessToken
		},
		data: {},
		dataType: 'json'
	});

	if (resp.code !== 0) {
		throw new Error(`换取用户凭证失败: ${resp.msg || JSON.stringify(resp)}`);
	}

	let userData = resp.data;
	if (typeof userData === 'string' && HIK_CONFIG.enableSecret) {
		userData = JSON.parse(decryptByPrivateKey(userData, privateKeyPem));
	} else if (userData && userData.bodySecret && HIK_CONFIG.enableSecret) {
		userData = JSON.parse(decryptByPrivateKey(userData.bodySecret, privateKeyPem));
	}

	if (!userData || !userData.userAccessToken) {
		throw new Error(`换取用户凭证失败: 返回数据异常 ${JSON.stringify(resp)}`);
	}

	const now = Math.floor(Date.now() / 1000);
	const expiresDays = parseInt(userData.expiresIn || '7', 10);
	const expiresAt = now + expiresDays * 86400;

	const cacheKey = `hik_user_access_token_${account.appKey}`;
	try {
		await vk.baseDao.updateAndReturn({
			dbName: 'hrm-attendance-hik-token',
			whereJson: {
				_id: cacheKey
			},
			dataJson: {
				user_access_token: userData.userAccessToken,
				refresh_user_token: userData.refreshUserToken || '',
				expires_at: expiresAt,
				update_time: now,
				account_index: account.index,
				app_key: account.appKey,
				team_no: userData.teamNo || '',
				person_no: userData.personNo || '',
				account_no: userData.accountNo || ''
			},
			addDataJson: {
				_id: cacheKey
			}
		});
	} catch (e) {
		console.log('[exchangeUserToken] 缓存写入失败(可忽略):', e.message);
	}

	return {
		userAccessToken: userData.userAccessToken,
		refreshUserToken: userData.refreshUserToken || '',
		expiresIn: expiresDays,
		teamNo: userData.teamNo || ''
	};
}

async function getCachedUserToken(vk, account) {
	const cacheKey = `hik_user_access_token_${account.appKey}`;
	const now = Math.floor(Date.now() / 1000);
	try {
		const cacheRes = await vk.baseDao.findById({
			dbName: 'hrm-attendance-hik-token',
			id: cacheKey
		});
		const cache = cacheRes && (cacheRes.data || cacheRes.rows || cacheRes);
		if (cache && cache.expires_at > now + HIK_CONFIG.tokenExpireBuffer) {
			return cache.user_access_token;
		}
	} catch (e) {
		/* 忽略 */ }
	return '';
}

async function hikPost(vk, account, tokenInfo, path, bodyParams) {
	const privateKeyPem = getPrivateKeyPem(account.appSecret);
	const url = `${HIK_CONFIG.baseUrl}${path}`;

	const userToken = await getCachedUserToken(vk, account);
	if (!userToken) {
		throw new Error(`缺少 User-Access-Token(账号${account.appKey})，请先通过授权链接完成授权`);
	}

	let requestBody = JSON.stringify(bodyParams);
	if (HIK_CONFIG.enableSecret) {
		requestBody = {
			bodySecret: encryptByPrivateKey(requestBody, privateKeyPem)
		};
	}

	const headers = {
		'App-Access-Token': tokenInfo.appAccessToken,
		'User-Access-Token': userToken
	};

	const resp = await vk.request({
		method: 'POST',
		url,
		header: headers,
		data: requestBody,
		contentType: 'json',
		dataType: 'json'
	});

	if (resp.code !== 0) {
		throw new Error(`请求 ${path} 失败: ${resp.msg || JSON.stringify(resp)}`);
	}

	let pageData = resp.data;
	if (typeof pageData === 'string' && HIK_CONFIG.enableSecret) {
		pageData = JSON.parse(decryptByPrivateKey(pageData, privateKeyPem));
	} else if (pageData && pageData.bodySecret && HIK_CONFIG.enableSecret) {
		pageData = JSON.parse(decryptByPrivateKey(pageData.bodySecret, privateKeyPem));
	}
	return pageData;
}

async function fetchAllPersons(vk, account, tokenInfo) {
	const size = 100;
	const maxPage = 500;
	let allPersons = [];
	let page = 1;
	let hasMore = true;

	while (hasMore && page <= maxPage) {
		const pageData = await hikPost(vk, account, tokenInfo, '/team/v1/person/page', {
			page,
			size
		});

		let records = [];
		if (Array.isArray(pageData)) records = pageData;
		else if (pageData && Array.isArray(pageData.data)) records = pageData.data;
		else if (pageData && Array.isArray(pageData.rows)) records = pageData.rows;
		else if (pageData && Array.isArray(pageData.list)) records = pageData.list;

		allPersons = allPersons.concat(records);
		if (records.length < size) hasMore = false;
		else {
			page++;
			await new Promise(r => setTimeout(r, 250));
		}
	}
	return allPersons;
}

async function syncJobNumber(vk, uid, {
	dryRun = false,
	personNames = []
} = {}) {
	const accounts = getAccounts();

	const empRes = await vk.baseDao.select({
		dbName: 'hrm-employees',
		whereJson: {},
		fieldJson: {
			employee_id: 1,
			employee_name: 1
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
	const dupNamesInEmp = new Set(Object.keys(empByName).filter(name => empByName[name].length > 1));

	const nameFilter = personNames && personNames.length > 0 ?
		new Set(personNames.map(n => String(n).trim()).filter(Boolean)) :
		null;

	const updated = [];
	const skipped = [];

	for (const account of accounts) {
		let tokenInfo;
		try {
			tokenInfo = await getAppAccessToken(vk, account);
		} catch (e) {
			skipped.push({
				accountIndex: account.appKey,
				personName: '(账号级)',
				personNo: '-',
				oldJobNumber: '',
				reason: `获取 Token 失败: ${e.message}`
			});
			continue;
		}

		let persons;
		try {
			persons = await fetchAllPersons(vk, account, tokenInfo);
		} catch (e) {
			skipped.push({
				accountIndex: account.appKey,
				personName: '(账号级)',
				personNo: '-',
				oldJobNumber: '',
				reason: `拉取人员列表失败: ${e.message}`
			});
			continue;
		}

		const hikByName = {};
		persons.forEach(p => {
			const name = (p.personName || '').trim();
			if (!name) return;
			if (!hikByName[name]) hikByName[name] = [];
			hikByName[name].push(p);
		});
		const dupNamesInHik = new Set(Object.keys(hikByName).filter(name => hikByName[name].length > 1));

		for (const person of persons) {
			const name = (person.personName || '').trim();
			const personNo = person.personNo || '';
			const oldJobNumber = person.jobNumber || '';

			if (nameFilter && !nameFilter.has(name)) continue;

			if (!name) {
				skipped.push({
					accountIndex: account.appKey,
					personName: '(无姓名)',
					personNo,
					oldJobNumber,
					reason: '海康侧人员无姓名'
				});
				continue;
			}
			if (dupNamesInHik.has(name)) {
				skipped.push({
					accountIndex: account.appKey,
					personName: name,
					personNo,
					oldJobNumber,
					reason: `海康系统存在重名（共 ${hikByName[name].length} 人），无法确定匹配对象`
				});
				continue;
			}
			if (dupNamesInEmp.has(name)) {
				skipped.push({
					accountIndex: account.appKey,
					personName: name,
					personNo,
					oldJobNumber,
					reason: `人事系统存在重名（共 ${empByName[name].length} 人），无法确定匹配对象`
				});
				continue;
			}
			const empList = empByName[name];
			if (!empList || empList.length === 0) {
				skipped.push({
					accountIndex: account.appKey,
					personName: name,
					personNo,
					oldJobNumber,
					reason: '人事系统未找到同名员工'
				});
				continue;
			}

			const emp = empList[0];
			const newJobNumber = String(emp.employee_id || '').replace(/-/g, '').trim();
			if (!newJobNumber) {
				skipped.push({
					accountIndex: account.appKey,
					personName: name,
					personNo,
					oldJobNumber,
					reason: '人事系统员工 employee_id 为空'
				});
				continue;
			}
			if (oldJobNumber === newJobNumber) continue;

			if (dryRun) {
				updated.push({
					accountIndex: account.appKey,
					personNo,
					personName: name,
					oldJobNumber,
					newJobNumber,
					employeeId: emp.employee_id,
					dryRun: true
				});
				continue;
			}

			try {
				await hikPost(vk, account, tokenInfo, '/team/v1/person/update', {
					personNo,
					personName: name,
					sex: String(person.sex || 0)
				});
				updated.push({
					accountIndex: account.appKey,
					personNo,
					personName: name,
					oldJobNumber,
					newJobNumber,
					employeeId: emp.employee_id
				});
				await new Promise(r => setTimeout(r, 50));
			} catch (e) {
				skipped.push({
					accountIndex: account.appKey,
					personName: name,
					personNo,
					oldJobNumber,
					reason: `更新接口调用失败: ${e.message}`
				});
			}
		}
	}

	const summary = {
		totalUpdated: updated.length,
		totalSkipped: skipped.length,
		skipByReason: {}
	};
	skipped.forEach(s => {
		summary.skipByReason[s.reason] = (summary.skipByReason[s.reason] || 0) + 1;
	});

	console.log(`[hikSyncJobNumber] 更新 ${updated.length} 人，跳过 ${skipped.length} 人`);
	return {
		updated,
		skipped,
		summary
	};
}