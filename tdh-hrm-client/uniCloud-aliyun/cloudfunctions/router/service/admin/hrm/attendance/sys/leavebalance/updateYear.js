const HrmService = require('../../../../../common/pub/class/hrm-service.js');

module.exports = {
    main: async (event) => {
        const { data = {}, userInfo, util } = event;
        const { vk, db, _ } = util;

        const { uid } = userInfo || {};
        const {
            from_year,
            to_year,
            employee_ids
        } = data;

        if (!from_year || !to_year) {
            return { code: -1, msg: '缺少源年度或目标年度' };
        }
        if (from_year === to_year) {
            return { code: -1, msg: '源年度和目标年度不能相同' };
        }

        const dbName = 'hrm-attendance-leavebalance';
        const logDbName = 'hrm-attendance-leavebalancelog';
        const nowTime = Date.now();

        // 1. 查询源年度所有额度记录
        const whereJson = { year: from_year };
        if (Array.isArray(employee_ids) && employee_ids.length > 0) {
            whereJson.employee_id = _.in(employee_ids);
        }

        const sourceRes = await vk.baseDao.selects({
            dbName,
            whereJson,
            pageIndex: 1,
            pageSize: 10000
        });
        const sourceList = sourceRes.rows || [];

        if (sourceList.length === 0) {
            return { code: -1, msg: `源年度 ${from_year} 没有可带入的额度记录` };
        }

        // 2. 查询目标年度已存在的记录（用于跳过重复）
        const existRes = await vk.baseDao.selects({
            dbName,
            whereJson: { year: to_year },
            pageIndex: 1,
            pageSize: 10000
        });
        const existList = existRes.rows || [];
        // 用 employee_id + leave_type_id 作为唯一键
        const existKeySet = new Set(
            existList.map(r => `${r.employee_id}_${r.leave_type_id}`)
        );

        // 3. 预加载公司ID缓存
        const hrmService = new HrmService(vk, db);
        const companyIdCache = {};

        let successCount = 0;
        let skipCount = 0;
        let failCount = 0;

        // 4. 逐条复制到目标年度
        for (const src of sourceList) {
            const key = `${src.employee_id}_${src.leave_type_id}`;

            // 目标年度已存在则跳过
            if (existKeySet.has(key)) {
                skipCount++;
                continue;
            }

            try {
                // 获取 company_id（走缓存）
                let companyId = companyIdCache[src.employee_id];
                if (companyId === undefined) {
                    companyId = await hrmService.getCompanyIdByKeyWithCache(src.employee_id);
                    companyIdCache[src.employee_id] = companyId;
                }

                // 计算带入后的额度：剩余额度 = 总额度 - 已用额度
                const totalMinutes = src.total_minutes || 0;
                const usedMinutes = src.used_minutes || 0;
                const remainMinutes = totalMinutes - usedMinutes;
                // 带入目标年度时：总额度 = 源年度剩余额度，已用归零
                const newTotal = remainMinutes > 0 ? remainMinutes : 0;

                const addData = {
                    company_id: companyId,
                    employee_id: src.employee_id,
                    leave_type_id: src.leave_type_id,
                    year: to_year,
                    total_minutes: newTotal,
                    used_minutes: 0,
                    adjust_reason: `从${from_year}年度带入`,
                    status: src.status,
                    remark: src.remark || '',
                    create_id: uid,
                    create_date: nowTime,
                    update_id: uid,
                    update_date: nowTime
                };

                const addRes = await vk.baseDao.add({
                    dbName,
                    dataJson: addData
                });

                // 写入额度变动日志
                if (newTotal > 0) {
                    await vk.baseDao.add({
                        dbName: logDbName,
                        dataJson: {
                            employee_id: src.employee_id,
                            leave_type_id: src.leave_type_id,
                            year: to_year,
                            change_type: 1, // 年度带入
                            change_amount: newTotal,
                            before_balance: 0,
                            after_balance: newTotal,
                            ref_id: addRes.id || '',
                            ref_type: 'year_carry_over',
                            remark: `从${from_year}年度带入剩余额度`,
                            update_id: uid,
                            update_date: nowTime
                        }
                    });
                }

                successCount++;
            } catch (err) {
                console.error('带入失败:', src._id, err);
                failCount++;
            }
        }

        return {
            code: 0,
            msg: `成功带入 ${successCount} 条，跳过已存在 ${skipCount} 条${failCount > 0 ? `，失败 ${failCount} 条` : ''}`,
            total: successCount,
            skip: skipCount,
            fail: failCount
        };
    }
};