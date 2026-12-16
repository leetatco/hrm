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
				<el-button type="success" size="small" icon="el-icon-circle-plus-outline"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-config-add')"
					@click="addBtn">添加</el-button>
				<el-button type="success" size="small" icon="el-icon-circle-plus-outline"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-config-add')"
					@click="addDatas">复制上月数据</el-button>
				<el-button type="primary" size="small" icon="el-icon-edit-outline"
					v-if="$hasRole('admin') || $hasPermission('hrm-attendance-config-add')" @click="exportExcelAll">
					导出全部
				</el-button>
			</el-row>
		</view>
		<!-- 自定义按钮区域结束 -->

		<!-- 表格组件开始 -->
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:right-btns="table1.rightBtns" :selection="true" :row-no="false" :pagination="true"
			:default-sort="{ name:'dorms.location', type:'asc',name:'dorm_id', type:'asc'}" @update="updateBtn"
			@delete="deleteBtn" @current-change="currentChange" @selection-change="selectionChange"></vk-data-table>
		<!-- 表格组件结束 -->

		<!-- 添加或编辑的弹窗开始 -->
		<vk-data-dialog v-model="form1.props.show" :title="form1.props.title" width="1000px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form v-model="form1.data" :rules="form1.props.rules" :action="form1.props.action"
				:before-action="form1.props.beforeAction" :form-type="form1.props.formType"
				:columns='form1.props.columns' label-width="100px" :inline="true" :columnsNumber="2"
				@success="form1.props.show = false;refresh();">

				<!-- ★ 住宿天数明细：逐人录入天数，实时显示分摊额 -->
				<template v-slot:stay_days_detail="scope">
					<div v-if="(scope.form || form1.data).employees && (scope.form || form1.data).employees.length">
						<div v-for="(emp, idx) in (scope.form || form1.data).employees" :key="emp.card || idx"
							style="display:flex;align-items:center;margin-bottom:6px;">
							<span style="width:90px;">{{ emp.employee_name || emp.card }}</span>
							<el-input-number v-model="emp.stay_days" :min="0" :max="31" :precision="0"
								size="small" style="width:120px;" @change="onStayDaysChange" />
							<span style="margin-left:8px;">天，分摊 {{ emp.share_cost || 0 }} 元</span>
						</div>
					</div>
					<div v-else style="color:#999;">请先选择入住员工</div>
				</template>

			</vk-data-form>
		</vk-data-dialog>
		<!-- 添加或编辑的弹窗结束 -->

		<!-- 页面内容结束 -->
	</view>
</template>

<script>
	let vk = uni.vk; // vk实例
	let originalForms = {}; // 表单初始化数据
	const colWidth = 200;
	let nowy = new Date(vk.pubfn.getOffsetTime(new Date(), {
		month: 0,
		mode: "before",
	})).getFullYear();

	let nowm = new Date(vk.pubfn.getOffsetTime(new Date(), {
		month: 0,
		mode: "before",
	})).getMonth();

	nowm = nowm > 9 ? nowm : `0${nowm}`;
	const nowym = vk.myfn.normalizeMonth(`${nowy}-${nowm}`);

	// 上上月
	let nowy1 = new Date(vk.pubfn.getOffsetTime(new Date(), {
		month: 1,
		mode: "before",
	})).getFullYear();

	let nowm1 = new Date(vk.pubfn.getOffsetTime(new Date(), {
		month: 1,
		mode: "before",
	})).getMonth();

	nowm1 = nowm1 > 9 ? nowm1 : `0${nowm1}`;
	const nowym1 = vk.myfn.normalizeMonth(`${nowy1}-${nowm1}`);

	export default {
		data() {
			return {
				loading: false,
				data: {},
				table1: {
					action: "admin/hrm/salary/sys/we/getList",
					rightBtns: [{
							mode: 'detail_auto',
							title: '详细',
							show: (item) => this.$hasRole('admin') || this.$hasPermission(
								'hrm-attendance-config-view')
						},
						{
							mode: 'update',
							title: '编辑',
							show: (item) => this.$hasRole('admin') || this.$hasPermission(
								'hrm-attendance-config-edit')
						},
						{
							mode: 'delete',
							title: '删除',
							show: (item) => this.$hasRole('admin') || this.$hasPermission(
								'hrm-attendance-config-delete')
						}
					],
					columns: [{
							key: "attendance_ym",
							title: "考勤日期",
							type: "date",
							dateType: "month",
							valueFormat: "yyyy-MM",
							format: "yyyy-MM"
						},
						{
							key: "cards",
							title: "身份证号",
							type: "html",
							width: colWidth,
							formatter: (val, row) => {
								let str = "<text>";
								(row.employees && row.employees.length ? row.employees : (row.cards ||
									[]).map(c => ({
										card: c
									}))).forEach(item => {
									str += (item.card || '') + "<br>";
								});
								str += "</text>";
								return str;
							}
						},
						{
							key: "employee_names",
							title: "员工姓名 / 住宿天数 / 分摊",
							type: "html",
							width: colWidth + 100,
							formatter: (val, row) => {
								let str = "<text>";
								(row.employees || []).forEach(item => {
									str +=
										`${item.employee_name || item.card || ''}（${item.stay_days || 0}天：${item.share_cost || 0}元）<br>`;
								});
								str += "</text>";
								return str;
							}
						},
						{
							key: "dorm_id",
							title: "房号",
							type: "html",
							width: colWidth,
							formatter: (val, row) =>
								`<text>${row.dorm_id}-${row.dorms ? row.dorms.location : ''}</text>`
						},
						{
							key: "last_month_water",
							title: "上月数",
							precision: 2,
							type: "number",
							width: colWidth - 100
						},
						{
							key: "current_month_water",
							title: "本月数",
							precision: 2,
							type: "number",
							width: colWidth - 100
						},
						{
							key: "unit_price_water",
							title: "单价",
							precision: 2,
							type: "number",
							width: colWidth - 100
						},
						{
							key: "water_cost",
							title: "水费",
							precision: 2,
							type: "number",
							width: colWidth - 100
						},
						{
							key: "last_month_electricity",
							title: "上月数",
							precision: 2,
							type: "number",
							width: colWidth - 100
						},
						{
							key: "current_month_electricity",
							title: "本月数",
							precision: 2,
							type: "number",
							width: colWidth - 100
						},
						{
							key: "unit_price_electricity",
							title: "单价",
							precision: 2,
							type: "number",
							width: colWidth - 100
						},
						{
							key: "electricity_cost",
							title: "电费",
							precision: 2,
							type: "number",
							width: colWidth - 100
						},
						{
							key: "total_cost",
							title: "总计(元)",
							precision: 2,
							type: "number",
							width: colWidth - 100
						},
						{
							key: "share_cost",
							title: "分摊(元/人天)",
							precision: 2,
							type: "number",
							show: ["detail"],
							width: colWidth - 100
						},
						{
							key: "comment",
							title: "备注",
							type: "text",
							width: colWidth,
							show: ["detail"]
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
					],
					multipleSelection: [],
					selectItem: ""
				},
				queryForm1: {
					formData: {
						attendance_ym: nowym
					},
					columns: [{
							key: "attendance_ym",
							title: "考勤日期",
							type: "date",
							dateType: "month",
							valueFormat: "yyyy-MM",
							format: "yyyy-MM",
							mode: "="
						},
						{
							key: "cards",
							title: "",
							type: "table-select",
							placeholder: "选择员工",
							action: "admin/hrm/employees/sys/getList",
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
							key: "dorm_id",
							title: "",
							type: "table-select",
							placeholder: "选择房号",
							action: "admin/hrm/dorm/sys/getList",
							multiple: false,
							columns: [{
									key: "dorm_id",
									title: "房号",
									type: "text",
									show: ["none"],
									idKey: true
								},
								{
									key: "dorm_id",
									title: "房号",
									type: "text",
									nameKey: true
								},
								{
									key: "dorm_rent",
									title: "租金",
									type: "number",
									nameKey: true
								},
								{
									key: "location",
									title: "宿舍地址",
									type: "text",
									nameKey: true
								}
							],
							queryColumns: [{
									key: "dorm_id",
									title: "房号",
									type: "text",
									width: colWidth - 50,
									mode: "%%"
								},
								{
									key: "dorm_rent",
									title: "租金",
									type: "number",
									width: colWidth - 50,
									mode: "%%"
								}, {
									key: "location",
									title: "宿舍地址",
									type: "text",
									width: colWidth,
									mode: "%%"
								}
							]
						}
					]
				},
				form1: {
					data: {
						attendance_ym: nowym
					},
					props: {
						beforeAction: (formData) => {
							const employees = formData.employees || [];
							const totalDays = employees.reduce((s, e) => s + (Number(e.stay_days) || 0), 0);
							if (totalDays <= 0) {
								vk.toast('请为入住员工填写住宿天数');
								return false;
							}
							this.computeCost(formData.water_cost, formData.electricity_cost, formData);
							return formData;
						},
						action: "",
						columns: [{
								key: "",
								title: "基础资料",
								type: "bar-title"
							},
							{
								key: "attendance_ym",
								title: "考勤日期",
								type: "date",
								dateType: "month",
								valueFormat: "yyyy-MM",
								format: "yyyy-MM",
								width: colWidth
							},
							{
								key: "dorm_id",
								title: "房号",
								type: "table-select",
								placeholder: "选择房号",
								action: "admin/hrm/dorm/sys/getList",
								multiple: false,
								columns: [{
										key: "dorm_id",
										title: "房号",
										type: "text",
										show: ["none"],
										idKey: true
									},
									{
										key: "dorm_id",
										title: "房号",
										type: "text",
										nameKey: true
									}, {
										key: "dorm_rent",
										title: "租金",
										type: "number",
										nameKey: true
									},
									{
										key: "location",
										title: "宿舍地址",
										type: "text",
										nameKey: true
									}
								],
								queryColumns: [{
										key: "dorm_id",
										title: "房号",
										type: "text",
										width: colWidth - 50,
										mode: "%%"
									},
									{
										key: "dorm_rent",
										title: "租金",
										type: "number",
										width: colWidth - 50,
										mode: "%%"
									}, {
										key: "location",
										title: "宿舍地址",
										type: "text",
										width: colWidth,
										mode: "%%"
									}
								]
							},
							{
								key: "cards",
								title: "入住员工",
								type: "table-select",
								placeholder: "选择员工",
								action: "admin/hrm/employees/sys/getList",
								oneLine: false,
								multiple: true,
								columns: [
									{ key: "employee_name", title: "员工姓名", type: "text", nameKey: true },
									{ key: "card", title: "身份证号码", type: "text", idKey: true }
								],
								queryColumns: [
									{ key: "employee_name", title: "员工姓名", type: "text", width: 150, mode: "%%" },
									{ key: "card", title: "身份证号码", type: "text", width: 150, mode: "%%" }
								],
								// ★ 修改 watch 逻辑，利用 option 直接获取姓名
								watch: ({ value, formData, option, $set }) => {
									const cards = Array.isArray(value) ? value : (value ? [value] : []);
									const oldMap = {};
									(formData.employees || []).forEach(e => {
										oldMap[e.card] = e;
									});
							
									if (!cards.length) {
										$set("employees", []);
										this.computeCost(formData.water_cost, formData.electricity_cost, formData);
										return;
									}
							
									const daysInMonth = new Date(
										Number((formData.attendance_ym || '').slice(0, 4)),
										Number((formData.attendance_ym || '').slice(5, 7)),
										0
									).getDate() || 30;
							
									// ★ option 是选中的完整对象数组，我们构建一个 card -> 信息 的映射表
									const selectedMap = {};
									if (option && Array.isArray(option)) {
										option.forEach(item => {
											selectedMap[item.card] = item;
										});
									}
							
									const employees = cards.map(card => {
										// 如果之前已经有这个员工的数据，保留原有的（包括天数和分摊）
										if (oldMap[card]) {
											return oldMap[card];
										}
										// 新的员工，直接从 option 中拿姓名和 ID
										const selectedEmp = selectedMap[card] || {};
										return {
											card,
											employee_id: selectedEmp.employee_id || '',
											employee_name: selectedEmp.employee_name || '', // ★ 这里现在能拿到了
											stay_days: daysInMonth,
											share_cost: 0
										};
									});
							
									$set("employees", employees);
									this.computeCost(formData.water_cost, formData.electricity_cost, formData);
								}
							},
							{
								key: "stay_days_detail",
								title: "住宿天数",
								type: "slot",
								width: colWidth * 2,
								tips: "为每位入住员工填写实际住宿天数，用于按天分摊水电费"
							},
							{
								key: "",
								title: "水费",
								type: "bar-title"
							},
							{
								key: "last_month_water",
								title: "上月数",
								precision: 2,
								type: "number",
								width: colWidth
							},
							{
								key: "current_month_water",
								title: "本月数",
								precision: 2,
								type: "number",
								width: colWidth
							},
							{
								key: "unit_price_water",
								title: "单价",
								precision: 2,
								type: "number",
								width: colWidth
							},
							{
								key: "water_cost",
								title: "水费",
								precision: 2,
								disabled: true,
								type: "number",
								width: colWidth
							},
							{
								key: "",
								title: "电费",
								type: "bar-title"
							},
							{
								key: "last_month_electricity",
								title: "上月数",
								precision: 2,
								type: "number",
								width: colWidth
							},
							{
								key: "current_month_electricity",
								title: "本月数",
								precision: 2,
								type: "number",
								width: colWidth
							},
							{
								key: "unit_price_electricity",
								title: "单价",
								precision: 2,
								type: "number",
								width: colWidth
							},
							{
								key: "electricity_cost",
								title: "电费",
								precision: 2,
								type: "number",
								disabled: true,
								width: colWidth
							},
							{
								key: "",
								title: "总计、分摊费用",
								type: "bar-title"
							},
							{
								key: "total_cost",
								title: "总计(元)",
								precision: 2,
								type: "number",
								disabled: true,
								width: colWidth
							},
							{
								key: "share_cost",
								title: "分摊(元/人天)",
								precision: 2,
								type: "number",
								show: ["none"],
								disabled: true,
								width: colWidth
							},
							{
								key: "comment",
								title: "备注",
								type: "textarea",
								maxlength: "100",
								showWordLimit: true,
								width: colWidth,
								autosize: {
									minRows: 4,
									maxRows: 10
								}
							}
						],
						rules: {
							attendance_ym: [{
								required: true,
								message: "该项不能为空",
								trigger: ['blur', 'change']
							}],
							dorm_id: [{
								required: true,
								message: "该项不能为空",
								trigger: ['blur', 'change']
							}],
							cards: [{
								required: true,
								message: "该项不能为空",
								trigger: ['blur', 'change']
							}],
							unit_price_water: [{
								validator: async (rule, value, callback) => {
									let last = this.form1.data.last_month_water || 0;
									let current = this.form1.data.current_month_water || 0;
									let unit = this.form1.data.unit_price_water || 0;
									let diff = current - last;
									let cost = diff > 0 ? diff * unit : 0;
									this.$set(this.form1.data, 'water_cost', cost);
									this.computeCost(cost, this.form1.data
										.electricity_cost);
								},
								trigger: ['blur', 'change']
							}],
							last_month_water: [{
								validator: async (rule, value, callback) => {
									let last = this.form1.data.last_month_water || 0;
									let current = this.form1.data.current_month_water || 0;
									let unit = this.form1.data.unit_price_water || 0;
									let diff = current - last;
									let cost = diff > 0 ? diff * unit : 0;
									this.$set(this.form1.data, 'water_cost', cost);
									this.computeCost(cost, this.form1.data
										.electricity_cost);
								},
								trigger: ['blur', 'change']
							}],
							current_month_water: [{
								validator: async (rule, value, callback) => {
									let last = this.form1.data.last_month_water || 0;
									let current = this.form1.data.current_month_water || 0;
									let unit = this.form1.data.unit_price_water || 0;
									let diff = current - last;
									let cost = diff > 0 ? diff * unit : 0;
									this.$set(this.form1.data, 'water_cost', cost);
									this.computeCost(cost, this.form1.data
										.electricity_cost);
								},
								trigger: ['blur', 'change']
							}],
							unit_price_electricity: [{
								validator: async (rule, value, callback) => {
									let last = this.form1.data.last_month_electricity || 0;
									let current = this.form1.data.current_month_electricity || 0;
									let unit = this.form1.data.unit_price_electricity || 0;
									let diff = current - last;
									let cost = diff > 0 ? diff * unit : 0;
									this.$set(this.form1.data, 'electricity_cost', cost);
									this.computeCost(this.form1.data.water_cost, cost);
								},
								trigger: ['blur', 'change']
							}],
							last_month_electricity: [{
								validator: async (rule, value, callback) => {
									let last = this.form1.data.last_month_electricity || 0;
									let current = this.form1.data.current_month_electricity || 0;
									let unit = this.form1.data.unit_price_electricity || 0;
									let diff = current - last;
									let cost = diff > 0 ? diff * unit : 0;
									this.$set(this.form1.data, 'electricity_cost', cost);
									this.computeCost(this.form1.data.water_cost, cost);
								},
								trigger: ['blur', 'change']
							}],
							current_month_electricity: [{
								validator: async (rule, value, callback) => {
									let last = this.form1.data.last_month_electricity || 0;
									let current = this.form1.data.current_month_electricity || 0;
									let unit = this.form1.data.unit_price_electricity || 0;
									let diff = current - last;
									let cost = diff > 0 ? diff * unit : 0;
									this.$set(this.form1.data, 'electricity_cost', cost);
									this.computeCost(this.form1.data.water_cost, cost);
								},
								trigger: ['blur', 'change']
							}]
						},
						formType: "",
						title: "",
						show: false
					}
				},
				formDatas: {}
			};
		},
		onLoad(options = {}) {
			this.options = options;
			this.init(options);
		},
		onReady() {},
		onShow() {},
		onHide() {},
		methods: {
			exportExcelAll() {
				this.$refs.table1.exportExcel({
					fileName: nowym + '人员水电费用信息',
					title: "正在导出数据...",
					columns: [{
							key: "attendance_ym",
							title: "考勤日期",
							type: "date",
							dateType: "month",
							valueFormat: "yyyy-MM",
							format: "yyyy-MM"
						},
						{
							key: "cards",
							title: "员工身份证号",
							type: "text",
							formatter: (val, row) => {
								let str = "<text>";
								(row.employees && row.employees.length ? row.employees : (row
									.cards || []).map(c => ({
										card: c
									}))).forEach(item => {
									str += (item.card || '') + "<br>";
								});
								str += "</text>";
								return str;
							}
						},
						{
							key: "employee_names",
							title: "员工姓名（住宿天数：分摊额）",
							type: "text",
							formatter: (val, row) => {
								let str = "<text>";
								(row.employees || []).forEach(item => {
									str +=
										`${item.employee_name || item.card || ''}（${item.stay_days || 0}天：${item.share_cost || 0}元）<br>`;
								});
								str += "</text>";
								return str;
							}
						},
						{
							key: "dorm_id",
							title: "房号",
							type: "text"
						},
						{
							key: "dorms.location",
							title: "宿舍地址",
							type: "text"
						},
						{
							key: "last_month_water",
							title: "上月数",
							precision: 2,
							type: "number"
						},
						{
							key: "current_month_water",
							title: "本月数",
							precision: 2,
							type: "number"
						},
						{
							key: "unit_price_water",
							title: "单价",
							precision: 2,
							type: "number"
						},
						{
							key: "water_cost",
							title: "水费",
							precision: 2,
							type: "number"
						},
						{
							key: "last_month_electricity",
							title: "上月数",
							precision: 2,
							type: "number"
						},
						{
							key: "current_month_electricity",
							title: "本月数",
							precision: 2,
							type: "number"
						},
						{
							key: "unit_price_electricity",
							title: "单价",
							precision: 2,
							type: "number"
						},
						{
							key: "electricity_cost",
							title: "电费",
							precision: 2,
							type: "number"
						},
						{
							key: "total_cost",
							title: "总计(元)",
							precision: 2,
							type: "number"
						},
						{
							key: "share_cost",
							title: "分摊(元/人天)",
							precision: 2,
							type: "number"
						},
						{
							key: "comment",
							title: "备注",
							type: "text"
						}
					],
					pageIndex: 1,
					pageSize: -1
				});
			},
			onStayDaysChange() {
				this.computeCost(this.form1.data.water_cost, this.form1.data.electricity_cost, this.form1
					.data);
			},
			computeCost(w_cost, e_cost, dataObj) {
				const data = dataObj || this.form1.data;
				const total = (Number(w_cost) || 0) + (Number(e_cost) || 0);
				const employees = data.employees || [];
				const totalDays = employees.reduce((sum, e) => sum + (Number(e.stay_days) || 0), 0);

				this.$set(data, 'total_cost', vk.pubfn.toDecimal(total, 2));
				this.$set(data, 'total_stay_days', totalDays);

				if (totalDays > 0 && total > 0) {
					let acc = 0;
					employees.forEach((e, i) => {
						const days = Number(e.stay_days) || 0;
						let v;
						if (i === employees.length - 1) {
							v = vk.pubfn.toDecimal(total - acc, 2);
						} else {
							v = vk.pubfn.toDecimal(total * days / totalDays, 2);
							acc += v;
						}
						this.$set(e, 'share_cost', v);
					});
					this.$set(data, 'share_cost', vk.pubfn.toDecimal(total / totalDays, 2));
				} else {
					employees.forEach(e => this.$set(e, 'share_cost', 0));
					this.$set(data, 'share_cost', 0);
				}
			},			
			async addDatas() {
				vk.confirm(`确定将删除${nowym}月全部数据，重新生成新数据！`, '提示', '确定', '取消', async res => {
					if (!res.confirm) return;
					let copyRes = await vk.callFunction({
						url: 'admin/hrm/salary/sys/we/getCopyList',
						title: '请求中...',
						data: {
							attendance_ym: nowym1
						}
					});
					if (copyRes.total == 0) {
						return vk.alert('没有上月数据，请联系相关人员！');
					}
					let delRes = await vk.callFunction({
						url: 'admin/hrm/salary/sys/we/delete',
						title: '请求中...',
						data: {
							attendance_ym: nowym
						}
					});
					if (delRes.code != 0) {
						return vk.alert('删除原数据失败！');
					}
					const daysInMonth = new Date(nowy, Number(nowm), 0).getDate() || 30;
					for (let s of copyRes.rows) {
						s.attendance_ym = nowym;
						s.last_month_electricity = s.current_month_electricity;
						if (!s.employees || !s.employees.length) {
							s.employees = (s.cards || []).map(card => ({
								card,
								employee_id: '',
								employee_name: '',
								stay_days: daysInMonth,
								share_cost: 0
							}));
						} else {
							s.employees.forEach(e => {
								e.stay_days = daysInMonth;
							});
						}
						s.total_cost = (Number(s.water_cost) || 0) + (Number(s
							.electricity_cost) || 0);
						s.total_stay_days = s.employees.length * daysInMonth;
						s.share_cost = s.total_stay_days > 0 ? vk.pubfn.toDecimal(s
							.total_cost / s.total_stay_days, 2) : 0;
						// 逐人重算分摊
						s.employees.forEach((e, i) => {
							e.share_cost = vk.pubfn.toDecimal(
								s.total_cost * (Number(e.stay_days) || 0) / s
								.total_stay_days, 2
							);
						});
						await vk.callFunction({
							url: 'admin/hrm/salary/sys/we/add',
							title: '请求中...',
							data: s
						});
					}
					vk.alert(`复制${nowym1}月${copyRes.total}条数据成功!`, '提示', '确定');
					this.refresh();
				});
			},
			init(options) {
				originalForms["form1"] = vk.pubfn.copyObject(this.form1);
			},
			pageTo(path) {
				vk.navigateTo(path);
			},
			resetForm() {
				vk.pubfn.resetForm(originalForms, this);
			},
			search() {
				this.$refs.table1.search();
			},
			refresh() {
				this.$refs.table1.refresh();
			},
			getCurrentRow() {
				return this.$refs.table1.getCurrentRow();
			},
			currentChange(val) {
				this.table1.selectItem = val;
			},
			selectionChange(list) {
				this.table1.multipleSelection = list;
			},
			addBtn() {
				this.resetForm();
				this.form1.props.action = 'admin/hrm/salary/sys/we/add';
				this.form1.props.formType = 'add';
				this.form1.props.title = '添加';
				this.form1.props.show = true;
			},
			updateBtn({
				item
			}) {
				this.form1.props.action = 'admin/hrm/salary/sys/we/update';
				this.form1.props.formType = 'update';
				this.form1.props.title = '编辑';
				this.form1.props.show = true;
				if ((!item.employees || !item.employees.length) && item.cards && item.cards.length) {
					const daysInMonth = new Date(
						Number((item.attendance_ym || '').slice(0, 4)),
						Number((item.attendance_ym || '').slice(5, 7)),
						0
					).getDate() || 30;
					item.employees = item.cards.map(card => ({
						card,
						employee_id: '',
						employee_name: '',
						stay_days: daysInMonth,
						share_cost: 0
					}));
				}
				this.form1.data = item;
				this.$nextTick(() => {
					this.computeCost(item.water_cost, item.electricity_cost, item);
				});
			},
			deleteBtn({
				item,
				deleteFn
			}) {
				deleteFn({
					action: "admin/hrm/salary/sys/we/delete",
					data: {
						_id: item._id
					}
				});
			},
			batchBtn(index) {
				switch (index) {
					case 1:
						vk.toast("批量操作按钮1");
						break;
					case 2:
						vk.toast("批量操作按钮2");
						break;
				}
			}
		},
		watch: {},
		computed: {}
	};
</script>
<style lang="scss" scoped>
	.page-body {}
</style>