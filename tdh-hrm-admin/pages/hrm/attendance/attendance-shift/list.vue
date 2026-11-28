<template>
	<view class="page-body">
		<!-- 搜索区域 -->
		<vk-data-table-query ref="queryForm1" v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search" @reset="resetForm">
			<template v-slot:company_id="{form}">
				<vk-data-input-tree-select v-model="form.company_id" action="admin/hrm/company/sys/getList"
					:props="{ list:'rows', value:'company_id', label:'company_name', children:'children' }"
					@change="toCompany" placeholder="请选择"></vk-data-input-tree-select>
			</template>
			<template v-slot:department_id="{form}">
				<vk-data-input-tree-select v-model="form.department_id" :localdata="departments" placeholder="请选择"
					@change="toDepartment"></vk-data-input-tree-select>
			</template>
		</vk-data-table-query>

		<!-- 操作按钮 -->
		<view class="vk-table-button-box">
			<el-row>
				<el-button type="success" size="small" icon="el-icon-circle-plus-outline"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-config-add')"
					@click="addBtn">添加</el-button>
			</el-row>
		</view>

		<!-- 表格区域：三级树形结构 -->
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:right-btns="table1.rightBtns" :selection="false" :row-no="false" :pagination="false"
			:tree-props="table1.treeProps" row-key="_id" :default-expand-all="false" @update="updateBtn"
			@delete="deleteBtn">
		</vk-data-table>

		<!-- 添加/编辑弹窗 -->
		<vk-data-dialog v-model="form1.props.show" :title="form1.props.title" width="950px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form ref="form1" v-model="form1.data" :rules="form1.props.rules" :action="form1.props.action"
				:form-type="form1.props.formType" :columns='form1.props.columns' label-width="100px" :inline="true"
				:columnsNumber="2" @success="form1.props.show = false;refresh();" :border="true"></vk-data-form>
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
				departments: [],
				table1: {
					action: "admin/hrm/attendance/sys/shift/getList",
					treeProps: {
						children: 'children',
						hasChildren: 'hasChildren'
					},
					rightBtns: [{
							mode: 'detail_auto',
							title: '详细',
							show: (row) => row.type === "shift" &&
								(this.$hasRole('admin') || this.$hasPermission('hrm-attendance-config-view'))
						},
						{
							mode: 'update',
							title: '编辑',
							show: (row) => row.type === "shift" &&
								(this.$hasRole('admin') || this.$hasPermission('hrm-attendance-config-edit'))
						},
						{
							mode: 'delete',
							title: '删除',
							show: (row) => row.type === "shift" &&
								(this.$hasRole('admin') || this.$hasPermission('hrm-attendance-config-delete'))
						}
					],
					columns: [{
							key: "company_name",
							title: "公司/部门/班次",
							type: "html",
							width: colWidth,
							// 去掉 fixed: true，避免树形展开图标因固定列而错位
							align: "left",
							formatter: (val, row) => {
								let icon = "";
								let name = "";
								if (row.type === "company") {
									icon = "el-icon-office-building";
									name = row.company_name || (row.companys && row.companys.company_name) || "";
								} else if (row.type === "department") {
									icon = "el-icon-folder";
									name = row.department_name || (row.departments && row.departments
										.department_name) || "";
								} else if (row.type === "shift") {
									icon = "el-icon-timer";
									name = row.shift_name || "";
								}
								return `<i class="${icon}" style="margin-right: 10px; font-size: 16px;"></i><span>${name}</span>`;
							}
						},
						{
							key: "shift_type",
							title: "班次类型",
							type: "text",
							width: colWidth - 50,
							formatter: (val, row) => {
								if (row.type !== "shift") return "";
								const map = {
									1: '固定班次',
									2: '弹性班次',
									3: '综合工时(全天)'
								};
								return map[val] || '未知';
							}
						},
						{
							key: "segments",
							title: "班次时段",
							type: "text",
							width: colWidth + 100,
							formatter: (val, row) => {
								if (row.type !== "shift") return "";
								if (!val || !Array.isArray(val) || val.length === 0) return '-';
								return val.map(seg => `${seg.name} ${seg.start_time}~${seg.end_time}`).join('，');
							}
						},
						{
							key: "rest_segments",
							title: "休息时段",
							type: "text",
							width: colWidth * 2,
							formatter: (val, row) => {
								if (row.type !== "shift" || row.shift_type !== 3) return "";
								if (!val || !Array.isArray(val) || val.length === 0) return '-';
								return val.map(rest => `${rest.name} ${rest.start_time}~${rest.end_time}`).join(
									'，');
							}
						},
						{
							key: "standard_work_minutes",
							title: "每日标准工时",
							type: "text",
							width: colWidth - 40,
							formatter: (val) => val ? vk.myfn.formatMinutes(val) : ''
						},
						{
							key: "status",
							title: "状态",
							type: "tag",
							width: colWidth - 80,
							data: [{
								value: false,
								label: "停用",
								tagType: "danger"
							}, {
								value: true,
								label: "启用",
								tagType: "success"
							}]
						},
						{
							key: "remark",
							title: "备注",
							type: "text",
							width: colWidth,
							formatter: (val, row) => row.type === "shift" ? val : ""
						},
						{
							key: "update_date",
							title: "更新时间",
							type: "time",
							width: colWidth,
							show: ["detail"]
						},
						{
							key: "users.nickname",
							title: "更新人",
							type: "text",
							width: colWidth,
							show: ["detail"]
						}
					]
				},
				queryForm1: {
					formData: {},
					columns: [{
							key: "shift_name",
							title: "班次名称",
							type: "text",
							width: colWidth,
							mode: "%%"
						},
						{
							key: "shift_type",
							title: "班次类型",
							type: "select",
							width: colWidth - 40,
							data: [{
									value: 1,
									label: "固定班次"
								},
								{
									value: 2,
									label: "弹性班次"
								},
								{
									value: 3,
									label: "综合工时(全天)"
								}
							],
							mode: "="
						},
						{
							key: "status",
							title: "状态",
							type: "select",
							width: colWidth - 80,
							data: [{
									value: true,
									label: "启用"
								},
								{
									value: false,
									label: "停用"
								}
							],
							mode: "="
						},
						{
							key: "company_id",
							title: "所属公司",
							type: "text",
							width: colWidth - 50,
							mode: "="
						},
						{
							key: "department_id",
							title: "所属部门",
							type: "text",
							width: colWidth - 50,
							mode: "="
						}
					]
				},
				form1: {
					data: {
						shift_name: '',
						shift_type: 1,
						company_id: "",
						department_id: "",
						segments: [{
								name: '上午',
								start_time: '08:30',
								end_time: '12:00'
							},
							{
								name: '下午',
								start_time: '13:30',
								end_time: '18:00'
							}
						],
						rest_segments: [{
							name: '中餐',
							start_time: '12:00',
							end_time: '13:30'
						}],
						status: true,
						remark: ''
					},
					props: {
						action: "",
						columns: [{
								key: "shift_name",
								title: "班次名称",
								type: "text",
								width: colWidth,
								required: true
							},
							{
								key: "shift_type",
								title: "班次类型",
								type: "select",
								width: colWidth * 1.5,
								required: true,
								data: [{
										value: 1,
										label: "固定班次"
									},
									{
										value: 2,
										label: "弹性班次"
									},
									{
										value: 3,
										label: "综合工时(全天)"
									}
								],
								watch: ({
									value
								}) => {
									if (value === 3) {
										this.$set(this.form1.data, 'segments', [{
											name: '全天',
											start_time: '00:00',
											end_time: '23:59'
										}]);
									} else if (value === 1 && (!this.form1.data.segments || this.form1.data
											.segments.length === 0)) {
										this.$set(this.form1.data, 'segments', [{
												name: '上午',
												start_time: '08:30',
												end_time: '12:00'
											},
											{
												name: '下午',
												start_time: '13:30',
												end_time: '18:00'
											}
										]);
									}
								}
							},
							{
								key: "company_id",
								title: "所属公司",
								type: "tree-select",
								width: colWidth,
								required: true,
								action: "admin/hrm/company/sys/getList",
								props: {
									list: "rows",
									value: "company_id",
									label: "company_name",
									children: "children"
								},
								watch: ({
									value,
									$set
								}) => {
									let item = vk.pubfn.getListItem(this.form1.props.columns, "key",
										"department_id");
									item.actionData.company_id = value;
									this.$set(this.form1.data, item.key, "");
								}
							},
							{
								key: "department_id",
								title: "所属部门",
								type: "tree-select",
								width: colWidth,
								required: true,
								action: "admin/hrm/department/pub/getList",
								props: {
									list: "rows",
									value: "department_id",
									label: "department_name",
									children: "children"
								},
								actionData: {
									company_id: "",
								}
							},
							{
								key: "status",
								title: "状态",
								type: "switch",
								width: colWidth - 80,
								defaultValue: true
							},
							{
								key: "standard_work_minutes",
								title: "每日标准工时",
								type: "number",
								width: colWidth - 40
							},
							{
								key: "segments",
								title: "班次时段",
								type: "array<object>",
								itemWidth: 400,
								showAdd: true,
								showClear: true,
								oneLine: true,
								showSort: true,
								columnIndexWidth: 50,
								hidden: false,
								defaultValue: {
									name: "",
									start_time: "",
									end_time: ""
								},
								rightBtns: ['copy', 'delete'],
								columns: [{
										key: "name",
										title: "时段名称",
										type: "text",
										width: 150,
										isUnique: true,
										rules: [{
											required: true,
											message: "名称不能为空",
											trigger: ["change", "blur"]
										}]
									},
									{
										key: "start_time",
										title: "上班时间",
										type: "time",
										width: 165,
										isUnique: true,
										valueFormat: "HH:mm",
										pickerOptions: {
											format: "HH:mm"
										},
										rules: [{
											required: true,
											message: "上班时间不能为空",
											trigger: ["change", "blur"]
										}]
									},
									{
										key: "end_time",
										title: "下班时间",
										type: "time",
										width: 165,
										isUnique: true,
										valueFormat: "HH:mm",
										pickerOptions: {
											format: "HH:mm"
										},
										rules: [{
											required: true,
											message: "下班时间不能为空",
											trigger: ["change", "blur"]
										}]
									}
								]
							},
							{
								key: "rest_segments",
								title: "休息时段",
								type: "array<object>",
								itemWidth: 400,
								showAdd: true,
								showClear: true,
								showSort: true,
								oneLine: true,
								columnIndexWidth: 50,
								hidden: true,
								defaultValue: {
									name: "中餐",
									start_time: "12:00",
									end_time: "13:30"
								},
								rightBtns: ['copy', 'delete'],
								columns: [{
										key: "name",
										title: "休息名称",
										type: "text",
										isUnique: true,
										width: 150,
										rules: [{
											required: true,
											message: "名称不能为空",
											trigger: ["change", "blur"]
										}]
									},
									{
										key: "start_time",
										title: "开始时间",
										isUnique: true,
										type: "time",
										width: 165,
										valueFormat: "HH:mm",
										pickerOptions: {
											format: "HH:mm"
										},
										rules: [{
											required: true,
											message: "不能为空",
											trigger: ["change", "blur"]
										}]
									},
									{
										key: "end_time",
										title: "结束时间",
										type: "time",
										isUnique: true,
										width: 165,
										valueFormat: "HH:mm",
										pickerOptions: {
											format: "HH:mm"
										},
										rules: [{
											required: true,
											message: "不能为空",
											trigger: ["change", "blur"]
										}]
									}
								]
							},
							{
								key: "remark",
								title: "备注",
								type: "textarea",
								maxlength: 500,
								width: colWidth * 3
							}
						],
						rules: {
							shift_name: [{
								required: true,
								message: "班次名称不能为空",
								trigger: "blur"
							}],
							shift_type: [{
								required: true,
								message: "班次类型不能为空",
								trigger: "change"
							}],
							company_id: [{
								required: true,
								message: "所属公司不能为空",
								trigger: ['blur', 'change']
							}],
							department_id: [{
								required: true,
								message: "所属部门不能为空",
								trigger: ['blur', 'change']
							}]
						},
						formType: "",
						title: "",
						show: false
					}
				}
			};
		},
		watch: {
			'form1.data.shift_type'(newVal) {
				const cols = this.form1.props.columns;
				const segCol = cols.find(c => c.key === 'segments');
				if (segCol) segCol.hidden = (newVal === 3);

				const restCol = cols.find(c => c.key === 'rest_segments');
				if (restCol) restCol.hidden = (newVal !== 3);
			}
		},
		onLoad(options = {}) {
			this.options = options;
			this.init(options);
		},
		methods: {
			init(options) {
				originalForms["form1"] = vk.pubfn.copyObject(this.form1);
			},
			search() {
				this.$refs.table1.search();
			},
			refresh() {
				this.$refs.table1.refresh();
			},
			resetForm() {
				this.departments = [];
				this.$set(this.form1, "department_id", "");
				vk.pubfn.resetForm(originalForms, this);
			},
			async beforeConfigChange() {
				const res = await vk.callFunction({
					url: 'admin/hrm/attendance/pub/checkSealStatus',
					data: {}
				});
				if (res.code !== 0) {
					vk.toast(res.msg || '检查失败');
					return false;
				}
				if (!res.hasUnsealed) return true;

				const confirm = await new Promise(resolve => {
					vk.confirm(
						`检测到 ${res.unsealedCount} 条未封存的历史考勤数据，修改前需要先封存。是否立即封存？`,
						'提示',
						'立即封存',
						'取消',
						(r) => resolve(r.confirm)
					);
				});
				if (!confirm) return false;

				const sealRes = await vk.callFunction({
					url: 'admin/hrm/attendance/sys/sealDailyData',
					title: '封存中...',
					data: {
						seal_date: res.suggestedSealDate
					}
				});
				if (sealRes.code === 0) {
					vk.toast(sealRes.msg || '封存成功');
					return true;
				} else {
					vk.toast(sealRes.msg || '封存失败');
					return false;
				}
			},
			addBtn() {
				this.resetForm();
				this.form1.props.action = 'admin/hrm/attendance/sys/shift/add';
				this.form1.props.formType = 'add';
				this.form1.props.title = '添加班次';
				this.form1.props.show = true;
			},
			async updateBtn({
				item
			}) {
				const canEdit = await this.beforeConfigChange();
				if (!canEdit) return;
				if (item.type !== "shift") return;

				let departmentItem = vk.pubfn.getListItem(this.form1.props.columns, "key", "department_id");
				departmentItem.actionData.company_id = item.company_id;

				this.form1.props.action = 'admin/hrm/attendance/sys/shift/update';
				this.form1.props.formType = 'update';
				this.form1.props.title = '编辑班次';
				this.form1.props.show = true;
				this.form1.data = {
					...item,
					segments: item.segments || [],
					rest_segments: item.rest_segments || []
				};
			},
			async deleteBtn({
				item,
				deleteFn
			}) {
				const canEdit = await this.beforeConfigChange();
				if (!canEdit) return;
				if (item.type !== "shift") return;

				deleteFn({
					action: "admin/hrm/attendance/sys/shift/delete",
					data: {
						_id: item._id
					}
				});
			},
			toTreeData(originalData) {
				if (!originalData || !Array.isArray(originalData)) return [];
				const convertNode = (node) => {
					return {
						value: node.department_id,
						label: node.department_name,
						manager: node.department_manager_id,
						children: node.children && node.children.length > 0 ?
							node.children.map(child => convertNode(child)) : []
					};
				};
				return originalData
					.filter(item => vk.pubfn.isNull(item.parent_department_id))
					.map(root => convertNode(root));
			},
			async toCompany(e) {
				this.departments = [];
				this.$refs.table1.queryParam.formData.department_id = "";
				this.$set(this.form1.data, "department_id", "");

				if (!e) {
					this.search();
					return;
				}

				let companyLabel = "";
				let companyList = this.$refs.queryForm1 && this.$refs.queryForm1.options ?
					this.$refs.queryForm1.options.company_id : null;
				if (Array.isArray(companyList)) {
					const found = companyList.find(o => o.value === e);
					if (found) companyLabel = found.label;
				}

				let res = await vk.callFunction({
					url: 'admin/hrm/department/pub/getList',
					title: '请求中...',
					data: {
						company_id: e
					},
				});

				const deptTree = this.toTreeData(res.rows || []);
				const treeData = [{
					value: e,
					label: companyLabel || "公司",
					children: deptTree
				}];

				this.departments = treeData;
				this.search();
			},
			toDepartment(e) {
				this.$set(this.queryForm1.formData, "department_id", e);
				this.search();
			}
		}
	};
</script>

<style lang="scss" scoped>
	.page-body {
		padding: 20rpx;
	}
</style>