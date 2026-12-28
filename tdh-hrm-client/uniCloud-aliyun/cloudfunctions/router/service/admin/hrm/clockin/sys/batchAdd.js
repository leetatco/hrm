/**
 * 批量新增打卡记录（按时间段先删后插）
 *
 * 调用方式：
 * vk.callFunction({
 *   url: 'admin/hrm/attendance/sys/clockin/batchAdd',
 *   data: {
 *     items: [ ...打卡记录数组... ],
 *     beginDate: '2026-10-14',
 *     endDate: '2026-10-14',
 *     personNos: ['CY0001', 'CY0002']   // 可选；有值则只删除这些人该时间段的旧数据
 *   }
 * })
 */

module.exports = {
	main: async (event) => {
		let {
			data = {}, util
		} = event;
		let {
			vk,
			pubFun,
			db,
			_
		} = util;

		let res = {
			code: 0,
			msg: 'ok'
		};
		let dbName = "hrm-clockin";

		let {
			items = [], beginDate, endDate, personNos = []
		} = data;

		if (!Array.isArray(items) || items.length === 0) {
			return {
				code: -1,
				msg: '没有需要新增的数据'
			};
		}
		if (!beginDate || !endDate) {
			return {
				code: -1,
				msg: 'beginDate 和 endDate 不能为空，格式为 "YYYY-MM-DD"'
			};
		}

		// personNos 归一化：只保留非空字符串，去重
		const personNoList = Array.isArray(personNos) ?
			[...new Set(personNos.map(s => String(s).trim()).filter(Boolean))] :
			[];

		// 1. 日期字符串转毫秒时间戳（beginDate 取当天 00:00:00，endDate 取当天 23:59:59）
		const beginTime = pubFun.dateToTimestamp(beginDate, false);
		const endTime = pubFun.dateToTimestamp(endDate, true);

		// 2. 构建删除条件：时间段 + 可选人员范围
		const whereJson = {
			clockintime: _.gte(beginTime).lte(endTime)
		};
		if (personNoList.length > 0) {
			whereJson.personNo = _.in(personNoList);
		}

		// 3. 删除该时间段内（可选：指定人员）已有的打卡记录（clockintime 是数字时间戳）
		const delRes = await vk.baseDao.delete({
			dbName,
			whereJson
		});
		console.log(
			`[batchAdd] 删除旧数据 ${delRes} 条，personNos=${personNoList.length > 0 ? personNoList.join(',') : '全部'}`
			);

		// 4. 批量插入新数据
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

		res.msg = personNoList.length > 0 ?
			`删除指定人员旧数据 ${delRes} 条，新增 ${addCount} 条` :
			`删除旧数据 ${delRes} 条，新增 ${addCount} 条`;
		res.addCount = addCount;
		res.delCount = delRes;
		res.personNos = personNoList;

		return res;
	}
}