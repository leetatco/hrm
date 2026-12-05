<template>
	<view class="page-body">
		<!-- 页面内容开始 -->

		<!-- 表格搜索组件开始 -->
		<vk-data-table-query v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search"></vk-data-table-query>
		<!-- 表格搜索组件结束 -->

		<!-- 自定义按钮区域开始 -->
		<view>
			<el-row>
				<el-button type="primary" size="small" icon="el-icon-edit-outline"
					v-if="$hasRole('admin') || $hasPermission('hrm-salary-config-add')" @click="exportExcelAll"> 导出全部
				</el-button>
			</el-row>
		</view>
		<!-- 自定义按钮区域结束 -->

		<!-- 表格组件开始 -->
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:right-btns="table1.rightBtns" :selection="true" :row-no="true" :pagination="true"
			@current-change="currentChange" @selection-change="selectionChange"></vk-data-table>
		<!-- 表格组件结束 -->

		<!-- 修改详情弹窗开始 -->
		<vk-data-dialog v-model="form1.props.show" :title="form1.props.title" width="900px" mode="form"
			:close-on-click-modal="false">
			<view class="log-detail" v-if="form1.props.show">
				<el-descriptions :column="2" border size="small">
					<el-descriptions-item label="员工姓名">
						{{ (form1.data.employees && form1.data.employees.employee_name) || '-' }}
					</el-descriptions-item>
					<el-descriptions-item label="身份证号码">
						{{ form1.data.card || '-' }}
					</el-descriptions-item>
					<el-descriptions-item label="操作人">
						{{ (form1.data.users && form1.data.users.nickname) || form1.data.update_id || '-' }}
					</el-descriptions-item>
					<el-descriptions-item label="操作时间">
						{{ formatTime(form1.data.update_date) }}
					</el-descriptions-item>
				</el-descriptions>

				<view class="section-title">修改差异</view>
				<el-table :data="diffTableData" border size="small" style="width: 100%">
					<el-table-column prop="label" label="字段" width="140"></el-table-column>
					<el-table-column prop="oldVal" label="修改前"></el-table-column>
					<el-table-column prop="newVal" label="修改后"></el-table-column>
				</el-table>

				<view class="section-title">修改前完整数据</view>
				<pre class="json-pre">{{ prettyJson(form1.data.old_data) }}</pre>

				<view class="section-title">修改后完整数据</view>
				<pre class="json-pre">{{ prettyJson(form1.data.new_data) }}</pre>
			</view>
		</vk-data-dialog>
		<!-- 修改详情弹窗结束 -->

		<!-- 页面内容结束 -->
	</view>
</template>

<script>
	let vk = uni.vk; // vk实例
	let originalForms = {}; // 表单初始化数据
	const colWidth = 200;

	// 薪资字段中文名映射（用于 diff 展示）
	const SALARY_FIELD_LABELS = {
		salary_type: '工资类型',
		total_salary: '综合工资',
		base_salary: '基本工资',
		performance_salary: '绩效工资',
		overtime_fee: '固定加班',
		penalty_fund: '社保补偿金',
		housing_fund: '公积补偿金',
		annual_allowance: '年度补偿金',
		floating_bonus: '浮动奖励',
		confidentiality_fee: '保密费',
		rest_type: '休息制度',
		confirm_id: '确认人',
		comment: '备注'
	};

	// 薪资类型值映射
	const SALARY_TYPE_LABELS = {
		1: '月薪',
		2: '日薪',
		3: '时薪'
	};

	// 休息制度值映射
	const REST_TYPE_LABELS = {
		SINGLE_OFF: '单休',
		DOUBLE_OFF: '双休',
		ALTERNATE: '大小周',
		NO_OFF: '无休'
	};

	// 将字段值转为可读文本
	function formatFieldValue(key, val) {
		if (val === undefined || val === null || val === '') return '-';
		if (key === 'salary_type') return SALARY_TYPE_LABELS[val] || String(val);
		if (key === 'rest_type') return REST_TYPE_LABELS[val] || String(val);
		return String(val);
	}

	export default {
		data() {
			// 页面数据变量
			return {
				// 页面是否请求中或加载中
				loading: false,
				// init请求返回的数据
				data: {

				},
				// 表格相关开始 -----------------------------------------------------------
				table1: {
					// 表格数据请求地址
					action: "admin/hrm/salary/sys/employees/getLogList",
					//按钮显示
					rightBtns: [{
						mode: 'detail_auto',
						title: '详细',
						show: (item) => {
							return this.$hasRole('admin') || this.$hasPermission('hrm-salary-config-view')
						}
					}],
					// 表格字段显示规则
					columns: [{
							"key": "employees.employee_name",
							"title": "员工姓名",
							"type": "text",
							"width": colWidth - 100
						},
						{
							"key": "card",
							"title": "身份证号码",
							"type": "text",
							"width": colWidth
						},
						{
							"key": "employees.departments.department_name",
							"title": "部门",
							"type": "text",
							"width": colWidth
						},
						{
							"key": "employees.positions.position_name",
							"title": "职务",
							"type": "text",
							"width": colWidth - 100
						},
						{
							"key": "diff",
							"title": "修改字段",
							"type": "html",
							"width": colWidth + 100,
							formatter: function(val, row, column, index) {
								if (!val || typeof val !== 'object') return '-';
								const keys = Object.keys(val);
								if (keys.length === 0) return '-';
								return keys.map(k => SALARY_FIELD_LABELS[k] || k).join('、');
							}
						},
						{
							"key": "diff",
							"title": "修改摘要",
							"type": "html",
							"width": colWidth + 200,
							formatter: function(val, row, column, index) {
							    if (!val || typeof val !== 'object') return '-';
							    const keys = Object.keys(val);
							    if (keys.length === 0) return '-';
							
							    // 遍历所有修改的字段，拼接展示
							    const htmlArr = keys.map(key => {
							        const label = SALARY_FIELD_LABELS[key] || key;
							        const oldVal = formatFieldValue(key, val[key] && val[key].old);
							        const newVal = formatFieldValue(key, val[key] && val[key].new);
							        
							        // 旧值灰色带删除线，新值蓝色
							        return `<div style="margin-bottom: 4px;">
							            <span style="color: #606266;">${label}：</span>
							            <span style="color: #909399; text-decoration: line-through; margin-right: 4px;">${oldVal}</span>
							            <span style="color: #409EFF; font-weight: bold;">→ ${newVal}</span>
							        </div>`;
							    });
							
							    return htmlArr.join('');
							}
						},
						{
							"key": "users.nickname",
							"title": "操作人",
							"type": "text",
							"width": colWidth - 100
						},
						{
							"key": "update_date",
							"title": "操作时间",
							"type": "date",
							"valueFormat": "yyyy-MM-dd hh:mm:ss",
							"dateType": "datetime",
							"width": colWidth
						}
					],
					// 多选框选中的值
					multipleSelection: [],
					// 当前高亮的记录
					selectItem: ""
				},
				// 表格相关结束 -----------------------------------------------------------
				// 表单相关开始 -----------------------------------------------------------
				// 查询表单请求数据
				queryForm1: {
					// 查询表单数据源，可在此设置默认值
					formData: {

					},
					// 查询表单的字段规则 fieldName:指定数据库字段名,不填默认等于key
					columns: [{
							key: "card",
							title: "",
							type: "table-select",
							placeholder: "选择员工",
							action: "admin/hrm/attendance/sys/getList",
							multiple: false,
							columns: [{
									key: "employee_name",
									title: "员工姓名",
									type: "text",
									nameKey: true
								},
								{
									key: "card",
									title: "身份证号码",
									type: "text",
									idKey: true

								}
							],
							queryColumns: [{
									key: "employee_name",
									title: "员工姓名",
									type: "text",
									width: 150,
									mode: "%%"
								},
								{
									key: "card",
									title: "身份证号码",
									type: "text",
									width: 150,
									mode: "%%"
								}

							]
						},
						{
							key: "update_name",
							title: "操作人姓名",
							type: "text",
							width: 150,
							mode: "%%"
						}
					]
				},
				form1: {
					// 表单请求数据，此处可以设置默认值
					data: {},
					// 表单属性
					props: {
						// 表单字段显示规则
						columns: [],
						// add 代表添加 update 代表修改
						formType: "",
						// 弹窗标题
						title: "",
						// 是否显示表单的弹窗
						show: false
					}
				},
				// 其他弹窗表单
				formDatas: {},
				// 表单相关结束 -----------------------------------------------------------
			};
		},
		// 监听 - 页面每次【加载时】执行(如：前进)
		onLoad(options = {}) {
			this.options = options;
			this.init(options);
		},
		// 监听 - 页面【首次渲染完成时】执行。注意如果渲染速度快，会在页面进入动画完成前触发
		onReady() {

		},
		// 监听 - 页面每次【显示时】执行(如：前进和返回) (页面每次出现在屏幕上都触发，包括从下级页面点返回露出当前页面)
		onShow() {

		},
		// 监听 - 页面每次【隐藏时】执行(如：返回)
		onHide() {

		},
		// 函数
		methods: {
			// 页面数据初始化函数
			init(options) {
				originalForms["form1"] = vk.pubfn.copyObject(this.form1);
			},
			// 页面跳转
			pageTo(path) {
				vk.navigateTo(path);
			},
			// 表单重置
			resetForm() {
				vk.pubfn.resetForm(originalForms, this);
			},
			// 搜索
			search() {
				this.$refs.table1.search();
			},
			// 刷新
			refresh() {
				this.$refs.table1.refresh();
			},
			// 获取当前选中的行的数据
			getCurrentRow() {
				return this.$refs.table1.getCurrentRow();
			},
			// 监听 - 行的选中高亮事件
			currentChange(val) {
				this.table1.selectItem = val;
			},
			// 当选择项发生变化时会触发该事件
			selectionChange(list) {
				this.table1.multipleSelection = list;
			},

			/**
			 * 查看详情（自定义按钮触发，如需使用请把 rightBtns 的 mode 改为 onClick）
			 * @param {Object} row 当前行数据
			 */
			detailFn(row) {
				this.form1.data = row;
				this.form1.props.title = '薪资修改详情';
				this.form1.props.show = true;
			},

			// 格式化时间戳
			formatTime(val) {
				if (!val) return '-';
				const d = new Date(val);
				const pad = n => n < 10 ? '0' + n : n;
				return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
			},

			// 美化 JSON
			prettyJson(val) {
				if (!val) return '-';
				try {
					return JSON.stringify(val, null, 2);
				} catch (e) {
					return String(val);
				}
			},

			// 导出xls表格文件（全部数据）
			exportExcelAll() {
				this.$refs.table1.exportExcel({
					fileName: new Date().getFullYear() + '薪资修改日志',
					title: "正在导出数据...",
					columns: this.table1.columns,
					pageIndex: 1,
					pageSize: -1, // 此值为-1，代表导出所有数据
				});
			}
		},
		// 监听属性
		watch: {

		},
		// 计算属性
		computed: {
			/**
			 * 将 diff 对象转为表格数据
			 * diff 结构: { key: { old, new } }
			 * 放在 computed 中，避免在 methods 里用 get 访问器导致组件初始化时 this.form1 未就绪报错
			 */
			diffTableData() {
				const diff = (this.form1 && this.form1.data && this.form1.data.diff) || null;
				if (!diff || typeof diff !== 'object') return [];
				return Object.keys(diff).map(key => ({
					key: key,
					label: SALARY_FIELD_LABELS[key] || key,
					oldVal: formatFieldValue(key, diff[key] && diff[key].old),
					newVal: formatFieldValue(key, diff[key] && diff[key].new)
				}));
			}
		}
	};
</script>
<style lang="scss" scoped>
	.page-body {}

	.log-detail {
		padding: 10rpx 0;

		.section-title {
			margin: 20rpx 0 10rpx;
			font-weight: bold;
			font-size: 16px;
			color: #303133;
			border-left: 4px solid #409EFF;
			padding-left: 10rpx;
		}

		.json-pre {
			background: #f5f7fa;
			border: 1px solid #e4e7ed;
			border-radius: 4px;
			padding: 12rpx;
			max-height: 300px;
			overflow: auto;
			font-size: 12px;
			line-height: 1.6;
			color: #303133;
			white-space: pre-wrap;
			word-break: break-all;
			margin: 0;
		}
	}
</style>