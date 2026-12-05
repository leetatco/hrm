module.exports = {
	/**
	 * 批量将总加班时长转为计薪加班时长
	 * @url admin/hrm/attendance/sys/monthlyAttendance/batchUpdateToPaid
	 * data 请求参数: { items: [ { _id: 'xxx', overtime_minutes: 120 } ] } 或 { ids: ['id1', 'id2'] }
	 */
	main: async (event) => {
		let {
			data = {}, userInfo, util
		} = event;
		let {
			vk,
			db,
			_
		} = util;
		let res = {
			code: 0,
			msg: 'ok'
		};

		let dbName = "hrm-attendance-monthly"; // 月度考勤汇总表

		// 获取前端传过来的参数
		let {
			items = [],
			ids = []
		} = data;

		// 兼容处理：如果前端传的是 items 数组，提取出 ids
		if (items.length > 0 && ids.length === 0) {
			ids = items.map(item => item._id).filter(Boolean);
		}

		// 参数验证开始
		if (!ids || !Array.isArray(ids) || ids.length === 0) {
			res.code = -1;
			res.msg = '请选择要处理的记录（缺少有效的ID）';
			return res;
		}

		// 业务逻辑开始-----------------------------------------------------------
		// 1. 根据传入的ID批量查询出原本的数据
		const monthlyRes = await vk.myfn.selectAll(util, dbName, {
			_id: _.in(ids)
		});

		const records = monthlyRes.rows || [];
		if (records.length === 0) {
			res.code = -1;
			res.msg = '未找到对应的月度考勤数据';
			return res;
		}

		// 2. 循环处理每条数据，把 overtime_minutes 赋给 overtime_paid_minutes
		const updateList = [];
		for (let record of records) {
			// 如果加班时长大于0才处理
			if (record.overtime_minutes > 0) {
				updateList.push({
					_id: record._id,
					// 按照业务要求，计薪加班等于总加班
					overtime_paid_minutes: record.overtime_minutes,
					update_id: userInfo.uid,
					update_date: new Date().getTime()
				});
			}
		}

		if (updateList.length === 0) {
			return {
				code: 0,
				msg: '所选记录中没有可转换的加班时长',
				count: 0
			};
		}

		// 3. 执行批量更新（由于不同记录的overtime_minutes不同，这里采用Promise.all并发更新）
		// 如果你数据量特别大（比如几千条），建议改用 addAll 覆盖或者分批执行
		const BATCH_SIZE = 100;
		let successCount = 0;

		for (let i = 0; i < updateList.length; i += BATCH_SIZE) {
			const batch = updateList.slice(i, i + BATCH_SIZE);
			await Promise.all(batch.map(item =>
				vk.baseDao.updateById({
					dbName,
					id: item._id,
					dataJson: {
						overtime_paid_minutes: item.overtime_paid_minutes,
						update_id: item.update_id,
						update_date: item.update_date
					}
				})
			));
			successCount += batch.length;
		}

		res.msg = `成功处理 ${successCount} 条记录`;
		res.count = successCount;
		// 业务逻辑结束-----------------------------------------------------------

		return res;
	}
};