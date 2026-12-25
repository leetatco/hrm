<template>
	<view class="page-body">
		<!-- 搜索区域 -->
		<vk-data-table-query ref="queryForm1" v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search" @reset="resetForm">
			<template v-slot:clockintime>
				<vk-data-input-date-time v-model="queryForm1.formData.clockintime"
					type="daterange"></vk-data-input-date-time>
			</template>
		</vk-data-table-query>

		<!-- 操作按钮 -->
		<view class="btn-group">
			<el-row>
				<el-button type="success" v-if="$hasRole('admin') || $hasPermission('hrm-attendance-add')" size="small"
					icon="el-icon-edit" @click="openImportDialog">导入打卡机数据</el-button>
				<el-button type="success" size="small" icon="el-icon-circle-plus-outline"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-add')" @click="addBtn">添加打卡记录</el-button>
				<el-button type="primary" size="small" icon="el-icon-download"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-export')"
					@click="exportExcel">导出全部</el-button>
				<el-button type="danger" size="small" icon="el-icon-delete"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-delete')"
					:disabled="table1.multipleSelection.length === 0"
					@click="batchDelete">批量删除</el-button>
				<!-- ★ 新增：同步海康工号 -->
				<el-button type="warning" size="small" icon="el-icon-refresh"
					v-if="$hasRole('admin')"
					@click="openSyncJobNumberDialog">同步海康工号</el-button>
			</el-row>
		</view>

		<!-- 表格区域 -->
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:right-btns="table1.rightBtns" :selection="true" :row-no="false" :pagination="true" @update="updateBtn"
			@delete="deleteBtn" @selection-change="selectionChange">
		</vk-data-table>

		<!-- 添加/编辑弹窗 -->
		<vk-data-dialog v-model="form1.props.show" :title="form1.props.title" width="950px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form ref="form1" v-model="form1.data" :rules="form1.props.rules" :action="form1.props.action"
				:form-type="form1.props.formType" :columns='form1.props.columns' label-width="140px" :inline="true"
				:columnsNumber="2" @success="form1.props.show = false;refresh();" :border="true"></vk-data-form>
		</vk-data-dialog>

		<!-- 导入打卡机数据弹窗 -->
		<vk-data-dialog v-model="importForm.props.show" title="导入打卡机数据" width="600px" mode="form"
			:close-on-click-modal="false">
			<el-form label-width="120px">
				<el-form-item label="打卡日期" required>
					<vk-data-input-date-time v-model="importForm.data.clockintime"
						type="daterange"></vk-data-input-date-time>
				</el-form-item>
				<el-form-item label="海康编号">
					<el-input v-model="importForm.data.personNo" placeholder="请输入海康编号（多个用英文逗号分隔,留空表示全部）"
						clearable></el-input>
				</el-form-item>
			</el-form>
			<view slot="footer" class="dialog-footer">
				<el-button @click="importForm.props.show = false">取 消</el-button>
				<el-button type="primary" :loading="importForm.props.loading" @click="importHKDates">确 定</el-button>
			</view>
		</vk-data-dialog>

		<!-- ★ 新增：同步海康工号弹窗 -->
		<vk-data-dialog v-model="syncJobForm.props.show" title="同步海康工号" width="620px" mode="form"
			:close-on-click-modal="false">
			<el-form label-width="120px">
				<el-form-item label="人员姓名">
					<el-input v-model="syncJobForm.data.personNames"
						placeholder="请输入人员姓名（多个用英文逗号分隔，留空表示全体）" clearable></el-input>
				</el-form-item>
				<el-form-item label="预演模式">
					<el-switch v-model="syncJobForm.data.dryRun"></el-switch>
					<view style="color:#909399;font-size:12px;line-height:1.5;margin-top:4px;">
						开启后只预演不实际更新，用于核对匹配结果
					</view>
				</el-form-item>
				<el-form-item label="授权账号">
					<el-select v-model="syncJobForm.data.appKey" placeholder="请选择要授权的账号" style="width:100%">
						<el-option v-for="item in accountList" :key="item.appKey"
							:label="`${item.label}（${item.appKey}）${item.hasToken ? ' ✅已授权' : ' ❌未授权'}`"
							:value="item.appKey"></el-option>
					</el-select>
					<view style="color:#909399;font-size:12px;line-height:1.5;margin-top:4px;">
						选择账号后点击“获取/更新用户授权”打开海康授权页
					</view>
				</el-form-item>
				<el-form-item label="用户授权">
					<el-button type="primary" size="mini" @click="openAuthUrl">获取/更新用户授权</el-button>
					<el-button size="mini" @click="checkAuthStatus">刷新授权状态</el-button>
				</el-form-item>
			</el-form>
			<view slot="footer" class="dialog-footer">
				<el-button @click="syncJobForm.props.show = false">取 消</el-button>
				<el-button type="primary" :loading="syncJobForm.props.loading" @click="doSyncJobNumber">确 定</el-button>
			</view>
		</vk-data-dialog>

		<!-- ★ 新增：同步结果弹窗（跳过明细展示） -->
		<vk-data-dialog v-model="syncResultForm.props.show" title="同步结果" width="900px" mode="form"
			:close-on-click-modal="false">
			<el-alert :title="syncResultForm.summary.title" type="info" :closable="false"
				style="margin-bottom:12px;"></el-alert>
			<el-table :data="syncResultForm.skipped" border size="mini" max-height="400">
				<el-table-column prop="accountIndex" label="账号appKey" width="180"></el-table-column>
				<el-table-column prop="personName" label="姓名" width="120"></el-table-column>
				<el-table-column prop="personNo" label="人员编号" width="150"></el-table-column>
				<el-table-column prop="oldJobNumber" label="原工号" width="140"></el-table-column>
				<el-table-column prop="reason" label="跳过原因" min-width="260"></el-table-column>
			</el-table>
			<view slot="footer" class="dialog-footer">
				<el-button type="primary" @click="syncResultForm.props.show = false">知道了</el-button>
			</view>
		</vk-data-dialog>
	</view>
</template>

<script>
	let vk = uni.vk;
	let originalForms = {};
	const colWidth = 200;
	export default {
		data() {
			return {
				table1: {
					action: "admin/hrm/clockin/sys/getList",
					multipleSelection: [],
					rightBtns: [{
							mode: 'detail_auto',
							title: '详细',
							show: () => this.$hasRole('admin') || this.$hasPermission('hrm-attendance-view')
						},
						{
							mode: 'update',
							title: '编辑',
							show: () => this.$hasRole('admin') || this.$hasPermission('hrm-attendance-edit')
						},
						{
							mode: 'delete',
							title: '删除',
							show: () => this.$hasRole('admin') || this.$hasPermission('hrm-attendance-delete')
						}
					],
					columns: [{
							key: "employee_id",
							title: "员工工号",
							type: "text",
							width: colWidth - 100,
							fixed: true
						},
						{
							key: "employee_name",
							title: "员工姓名",
							type: "text",
							width: colWidth - 100,
							formatter: (val, row) => row.employees ? row.employees.employee_name : ''
						},
						{
							key: "clockintime",
							title: "打卡时间",
							type: "date",
							width: colWidth,
							sortable: true,
							valueFormat: "yyyy-MM-dd hh:mm:ss",
							dateType: "datetime"
						},
						{
							key: "type",
							title: "打卡类型",
							type: "tag",
							width: colWidth - 60,
							data: [{
									value: "公司卡",
										label: "公司卡",
									tagType: "success"
								},
								{
									value: "出差卡",
									label: "出差卡",
									tagType: "warning"
								}
							]
						},
						{
							key: "position",
							title: "打卡地点",
							type: "text",
							width: colWidth
						},
						{
							key: "img",
							title: "考勤图片",
							type: "image",
							width: colWidth - 60
						},
						{
							key: "remark",
							title: "备注",
							type: "text",
							width: colWidth
						},
						{
							key: "update_date",
							title: "更新时间",
							type: "date",
							width: colWidth,
							show: ["detail"],
							valueFormat: "yyyy-MM-dd hh:mm:ss",
							dateType: "datetime"
						},
						{
							key: "users.nickname",
							title: "操作人",
							type: "text",
							width: colWidth,
							show: ["detail"]
						}
					]
				},
				queryForm1: {
					formData: {},
					columns: [{
							key: "employee_id",
							title: "工号",
							type: "text",
							mode: "%*"
						},
						{
							key: "company_id",
							title: "公司名称",
							type: "remote-select",
							placeholder: "请选择公司名称",
							action: "admin/hrm/company/sys/getList",
							width: colWidth,
							props: {
								list: "rows",
								value: "company_id",
								label: "company_name"
							},
							showAll: true,
							actionData: {
								pageSize: 1000
							},
							mode: "="
						},
						{
							key: "type",
							title: "打卡类型",
							type: "select",
							width: colWidth - 60,
							data: [{
									value: "公司卡",
									label: "公司卡"
								},
								{
									value: "出差卡",
									label: "出差卡"
								}
							],
							mode: "="
						},
						{
							key: "clockintime",
							title: "打卡日期",
							type: "datetimerange",
							width: colWidth + 120,
							mode: "[]"
						}
					]
				},
				form1: {
					data: {
						employee_id: '',
						clockintime: '',
						type: "公司卡",
						wifis: { address: '' },
						img: '',
						remark: ''
					},
					props: {
						action: "",
						columns: [{
								key: "employee_id",
								title: "员工",
								type: "table-select",
								placeholder: "请选择员工",
								width: colWidth + 40,
								action: "admin/hrm/employees/sys/getList",
								multiple: false,
								columns: [{
										key: "employee_id",
										title: "员工工号",
										type: "text",
										idKey: true
									},
									{
										key: "employee_name",
										title: "员工姓名",
										type: "text",
										nameKey: true
									},
								],
								queryColumns: [{
										key: "employee_id",
										title: "员工工号",
										type: "text",
										width: 150,
										mode: "%%"
									},
									{
										key: "employee_name",
										title: "员工姓名",
										type: "text",
										width: 150,
										mode: "%%"
									},
								]
							},
							{
								key: "clockintime",
								title: "打卡时间",
								type: "date",
								width: colWidth,
								required: true,
								valueFormat: "yyyy-MM-dd HH:mm:ss",
								dateType: "datetime",
								placeholder: "请选择打卡时间"
							},
							{
								key: "type",
								title: "打卡类型",
								type: "select",
								width: colWidth - 60,
								required: true,
								data: [{
										value: "公司卡",
										label: "公司卡"
									},
									{
										value: "出差卡",
										label: "出差卡"
									}
								]
							},
							{
								key: "position",
								title: "允许打卡地点",
								type: "text",
								width: colWidth,
								placeholder: "请输入打卡地点"
							},
							{
								key: "img",
								title: "考勤图片",
								type: "image",
								disabled: true,
								width: colWidth,
								limit: 1,
								placeholder: "请上传考勤图片"
							},
							{
								key: "remark",
								title: "备注",
								type: "textarea",
								width: colWidth,
								rows: 8,
								placeholder: "请输入备注"
							}
						],
						rules: {
							employee_id: [{ required: true, message: "员工工号不能为空", trigger: "blur" }],
							employee_name: [{ required: true, message: "员工姓名不能为空", trigger: "blur" }],
							clockintime: [{ required: true, message: "打卡时间不能为空", trigger: "change" }],
							type: [{ required: true, message: "打卡类型不能为空", trigger: "change" }]
						},
						formType: "",
						title: "",
						show: false
					}
				},
				importForm: {
					data: { clockintime: [], personNo: "" },
					props: { show: false, loading: false }
				},
				// ★ 同步海康工号弹窗
				syncJobForm: {
					data: {
						personNames: "",
						dryRun: false,
						appKey: "" 
					},
					props: {
						show: false,
						loading: false
					}
				},
				// ★ 同步结果弹窗
				syncResultForm: {
					summary: { title: "" },
					skipped: [],
					props: { show: false }
				},
				// 账号列表 + 授权状态
				accountList: []
			};
		},
		onLoad() {
			originalForms = { form1: vk.pubfn.copyObject(this.form1) };
		},
		methods: {
			pageTo(path) { vk.navigateTo(path); },
			resetForm() { vk.pubfn.resetForm(originalForms, this); },
			search() { this.$refs.table1.search(); },
			refresh() { this.$refs.table1.refresh(); },
			selectionChange(list) { this.table1.multipleSelection = list; },
			addBtn() {
				this.resetForm();
				this.form1.props.action = 'admin/hrm/clockin/sys/add';
				this.form1.props.formType = 'add';
				this.form1.props.title = '添加打卡记录';
				this.form1.props.show = true;
			},
			updateBtn({ item }) {
				const formData = { ...item };
				if (formData.clockintime && typeof formData.clockintime !== 'string') {
					formData.clockintime = this.formatDate(new Date(formData.clockintime));
				}
				this.form1.props.action = 'admin/hrm/clockin/sys/update';
				this.form1.props.formType = 'update';
				this.form1.props.title = '编辑打卡记录';
				this.form1.props.show = true;
				this.form1.data = formData;
			},
			deleteBtn({ item, deleteFn }) {
				deleteFn({ action: "admin/hrm/clockin/sys/delete", data: { _id: item._id } });
			},
			batchDelete() {
				const list = this.table1.multipleSelection;
				if (!list || list.length === 0) return vk.alert('请先选择要删除的数据');
				vk.confirm(`确定删除选中的 ${list.length} 条打卡记录吗？`, '提示', '确定', '取消', async (res) => {
					if (res.confirm) {
						const ids = list.map(item => item._id);
						const delRes = await vk.callFunction({
							url: "admin/hrm/clockin/sys/batchDelet",
							title: "删除中...",
							data: { ids }
						});
						if (delRes.code === 0) {
							vk.alert(`${delRes.total}条打卡记录，批量删除成功`);
							this.table1.multipleSelection = [];
							this.refresh();
						} else {
							vk.alert(delRes.msg || '批量删除失败');
						}
					}
				});
			},
			exportExcel() {
				this.$refs.table1.exportExcel({
					fileName: new Date().getFullYear() + '打卡明细',
					title: "正在导出数据...",
					columns: this.table1.columns.filter(c => c.key !== '_id' && c.type !== 'image'),
					pageIndex: 1,
					pageSize: -1
				});
			},
			formatDate(date) {
				if (!date) return '';
				const year = date.getFullYear();
				const month = String(date.getMonth() + 1).padStart(2, '0');
				const day = String(date.getDate()).padStart(2, '0');
				const hours = String(date.getHours()).padStart(2, '0');
				const minutes = String(date.getMinutes()).padStart(2, '0');
				const seconds = String(date.getSeconds()).padStart(2, '0');
				return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
			},
			openImportDialog() {
				this.importForm.data.clockintime = [];
				this.importForm.data.personNo = "";
				this.importForm.props.loading = false;
				this.importForm.props.show = true;
			},
			async importHKDates() {
				const clockintime = this.importForm.data.clockintime || [];
				if (vk.pubfn.isNull(clockintime) || clockintime.length < 2) return vk.alert('打卡日期不能为空！');
				let personNos = [];
				const personNoStr = (this.importForm.data.personNo || '').trim();
				if (personNoStr) personNos = personNoStr.split(',').map(s => s.trim()).filter(Boolean);
				try {
					this.importForm.props.loading = true;
					const hikRes = await vk.callFunction({
						url: 'admin/hrm/clockin/pub/hikOpenApi',
						title: "正在导入数据...",
						data: {
							action: 'getOriginRecords',
							beginDate: vk.pubfn.timeFormat(new Date(clockintime[0]), 'yyyy-MM-dd'),
							endDate: vk.pubfn.timeFormat(new Date(clockintime[1]), 'yyyy-MM-dd'),
							personNos
						}
					});
					if (hikRes.code === 0 && hikRes.rows.length > 0) {
						const addRes = await vk.callFunction({
							url: 'admin/hrm/clockin/sys/batchAdd',
							data: {
								items: hikRes.rows,
								beginDate: vk.pubfn.timeFormat(new Date(clockintime[0]), 'yyyy-MM-dd'),
								endDate: vk.pubfn.timeFormat(new Date(clockintime[1]), 'yyyy-MM-dd')
							}
						});
						if (addRes.code === 0) {
							this.importForm.props.show = false;
							vk.alert(addRes.msg);
							this.search();
						} else vk.alert('导入失败');
					} else vk.alert('未拉取到打卡数据');
				} catch (error) {
					console.error('导入打卡机数据失败:', error);
					vk.alert(`导入失败: ${error.message}`);
				} finally {
					this.importForm.props.loading = false;
				}
			},

			// ==================== ★ 同步海康工号相关 ====================
			async loadAccountList() {
				try {
					const res = await vk.callFunction({
						url: 'admin/hrm/clockin/pub/hikSyncJobNumber',
						data: { action: 'getAccountTokenStatus' }
					});
					if (res.code === 0) {
						this.accountList = res.rows || [];
					}
				} catch (e) {
					console.error('加载账号列表失败:', e);
				}
			},
			async openSyncJobNumberDialog() {
				this.syncJobForm.data.personNames = "";
				this.syncJobForm.data.dryRun = false;
				this.syncJobForm.data.appKey = "";
				this.syncJobForm.props.loading = false;
				this.syncJobForm.props.show = true;
				await this.loadAccountList();
				// 默认选中第一个账号
				if (!this.syncJobForm.data.appKey && this.accountList.length > 0) {
					this.syncJobForm.data.appKey = this.accountList[0].appKey;
				}
			},
			async doSyncJobNumber() {
				let personNames = [];
				const nameStr = (this.syncJobForm.data.personNames || '').trim();
				if (nameStr) personNames = nameStr.split(',').map(s => s.trim()).filter(Boolean);
				try {
					this.syncJobForm.props.loading = true;
					const res = await vk.callFunction({
						url: 'admin/hrm/clockin/pub/hikSyncJobNumber',
						title: "正在同步海康工号...",
						data: {
							action: 'syncJobNumber',
							dryRun: this.syncJobForm.data.dryRun,
							personNames
						}
					});
					if (res.code === 0) {
						this.syncJobForm.props.show = false;
						const { skipped = [], summary = {} } = res.rows || {};
						if (skipped.length > 0) {
							this.syncResultForm.skipped = skipped;
							this.syncResultForm.summary.title =
								`更新成功 ${summary.totalUpdated || 0} 人，跳过 ${summary.totalSkipped || 0} 人` +
								(this.syncJobForm.data.dryRun ? '（预演模式，未实际更新）' : '') +
								'。请根据下方跳过原因手动处理：';
							this.syncResultForm.props.show = true;
						} else {
							vk.alert(`更新成功 ${summary.totalUpdated || 0} 人` +
								(this.syncJobForm.data.dryRun ? '（预演模式，未实际更新）' : ''));
						}
					} else {
						vk.alert(res.msg || '同步失败');
					}
				} catch (error) {
					console.error('同步海康工号失败:', error);
					vk.alert(`同步失败: ${error.message}`);
				} finally {
					this.syncJobForm.props.loading = false;
				}
			},
			// 拼授权链接并新窗口打开
			openAuthUrl() {
				const appKey = this.syncJobForm.data.appKey;
				if (!appKey) return vk.alert('请先选择要授权的账号');
				// 重定向URL取云函数配置，这里与海康后台审核通过的保持一致
				const redirectUrl = 'https://fc-mp-172c1e9f-d637-4510-916b-3f73d0c2de3c.next.bspapp.com/api/hik/pub/callback';
				const url = `https://open.hikiot.com/oauth/authenticate?state=${encodeURIComponent(appKey)}&appKey=${encodeURIComponent(appKey)}&redirectUrl=${encodeURIComponent(redirectUrl)}`;
				window.open(url, '_blank');
			},
			// 检查授权状态
			async checkAuthStatus() {
				await this.loadAccountList();
				const okList = this.accountList.filter(i => i.hasToken).map(i => i.label);
				vk.alert(`已授权账号：${okList.length ? okList.join('、') : '无'}`);
			}
		}
	};
</script>

<style lang="scss" scoped>
	.page-body { padding: 20rpx; }
	.btn-group { margin: 20rpx 0; }
	.dialog-footer { text-align: right; }
</style>