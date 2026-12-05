<template>
	<view class="select-multiple-wrapper">
		<!-- 触发区域 -->
		<view class="input-box" @click="openPopup">
			<view class="input-content" :class="{ 'is-empty': !displayText }">
				{{ displayText || placeholder }}
			</view>
			<u-icon name="arrow-right" color="#c0c4cc" size="28"></u-icon>
		</view>

		<!-- 原生遮罩弹窗（最顶层，保证一定能显示） -->
		<view v-if="showPopup" class="native-mask" @touchmove.stop.prevent @click="closePopup">
			<view class="native-popup" @click.stop>
				<view class="popup-content">
					<view class="popup-header">
						<text class="header-title">{{ field.label || '选择数据' }}</text>
						<u-icon name="close" size="32" color="#909399" @click="closePopup"></u-icon>
					</view>
					
					<!-- 搜索 -->
					<view class="search-box">
						<u-search v-model="keyword" placeholder="搜索关键字" :show-action="false" shape="round" @change="onSearch" @search="onSearch"></u-search>
					</view>

					<!-- 左右分栏：左侧待选，右侧已选 -->
					<view class="split-layout">
						<!-- 左侧 -->
						<view class="left-col">
							<view class="col-header">
								<text class="col-title">待选</text>
							</view>
							<scroll-view scroll-y class="list-scroll">
								<view v-if="loading" class="loading-box">
									<u-loading-icon text="加载中..."></u-loading-icon>
								</view>
								<template v-else>
									<view 
										v-for="item in filteredList" 
										:key="getVal(item)" 
										class="list-item"
										@click="toggleSelect(item)"
									>
										<view class="item-info">
											<text class="item-name">{{ getLabel(item) }}</text>
											<text class="item-id">{{ getVal(item) }}</text>
										</view>
										<u-icon name="plus-circle" color="#2979ff" size="36"></u-icon>
									</view>
									<u-empty v-if="filteredList.length === 0" mode="search" text="无数据" marginTop="30"></u-empty>
								</template>
							</scroll-view>
						</view>

						<!-- 右侧 -->
						<view class="right-col">
							<view class="col-header">
								<text class="col-title">已选 ({{ selectedList.length }})</text>
								<text class="clear-btn" @click="clearAll" v-if="selectedList.length > 0">清空</text>
							</view>
							<scroll-view scroll-y class="list-scroll">
								<view 
									v-for="item in filteredSelectedList" 
									:key="'sel_' + getVal(item)" 
									class="list-item selected-item"
									@click="toggleSelect(item)"
								>
									<view class="item-info">
										<text class="item-name">{{ getLabel(item) }}</text>
										<text class="item-id">{{ getVal(item) }}</text>
									</view>
									<u-icon name="minus-circle" color="#fa3534" size="36"></u-icon>
								</view>
								<u-empty v-if="filteredSelectedList.length === 0" mode="data" text="未选择" marginTop="30"></u-empty>
							</scroll-view>
						</view>
					</view>

					<!-- 底部按钮 -->
					<view class="popup-footer">
						<u-button type="primary" shape="circle" size="normal" @click="confirm" customStyle="width: 100%; height: 80rpx; font-size: 32rpx;">确定</u-button>
					</view>
				</view>
			</view>
		</view>
	</view>
</template>

<script setup>
import { ref, watch, computed } from 'vue';

const props = defineProps({
	// 绑定的 id 数组
	modelValue: {
		type: [Array, String],
		default: () => []
	},
	// 绑定的文本名字（用于显示）
	namesValue: {
		type: String,
		default: ''
	},
	// 直接接收整个字段 JSON 配置
	field: {
		type: Object,
		default: () => ({})
	},
	disabled: {
		type: Boolean,
		default: false
	}
});

const emit = defineEmits(['update:modelValue', 'update:namesValue', 'change']);

const showPopup = ref(false);
const keyword = ref('');
const loading = ref(false);
const list = ref([]); // 待选数据
const selectedList = ref([]); // 已选数据
const displayText = ref('');

// 从 columns 配置中解析出 value 和 label 对应的 key
const idKey = computed(() => {
	const col = props.field.columns?.find(c => c.idKey);
	return col ? col.key : (props.field.props?.value || '_id');
});
const nameKey = computed(() => {
	const col = props.field.columns?.find(c => c.nameKey);
	return col ? col.key : (props.field.props?.label || 'name');
});

const getVal = (item) => item[idKey.value];
const getLabel = (item) => item[nameKey.value];

// 回显名字
watch(() => props.namesValue, (val) => {
	displayText.value = val;
}, { immediate: true });

// 监听弹窗打开，去请求数据
watch(showPopup, (val) => {
	if (val) {
		keyword.value = '';
		fetchData();
	}
});

const getSafeIds = () => {
	if (Array.isArray(props.modelValue)) return props.modelValue;
	if (typeof props.modelValue === 'string' && props.modelValue) {
		return props.modelValue.split(',').filter(Boolean);
	}
	return [];
};

const openPopup = () => {
	if (props.disabled) return;
	showPopup.value = true;
	// 回显已选的 ID
	const safeIds = getSafeIds();
	selectedList.value = safeIds.map(id => ({ [idKey.value]: id, [nameKey.value]: '' }));
};

const closePopup = () => {
	showPopup.value = false;
};

let searchTimer = null;
const onSearch = () => {
	clearTimeout(searchTimer);
	searchTimer = setTimeout(() => {
		fetchData();
	}, 500);
};

// ★ 核心：根据 JSON 里的 action 动态请求数据
const fetchData = async () => {
	if (!props.field.action) return;
	loading.value = true;
	try {
		const res = await uni.vk.callFunction({
			url: props.field.action,
			data: {
				pageIndex: 1,
				pageSize: 100,
				columns: props.field.queryColumns || props.field.columns || [],
				formData: {
					...(props.field.actionData || {}),
					// 将搜索词同时赋给所有支持模糊搜索的字段
					[props.field.queryColumns?.[0]?.key]: keyword.value || undefined,
					[props.field.queryColumns?.[1]?.key]: keyword.value || undefined
				}
			}
		});
		if (res.code === 0) {
			list.value = res.rows || [];
			// 恢复已选人员的名字
			selectedList.value.forEach(sel => {
				if (!sel[nameKey.value]) {
					const found = list.value.find(e => getVal(e) === sel[idKey.value]);
					if (found) sel[nameKey.value] = getLabel(found);
				}
			});
		}
	} catch (e) {
		console.error(e);
	} finally {
		loading.value = false;
	}
};

const toggleSelect = (item) => {
	const val = getVal(item);
	const index = selectedList.value.findIndex(i => getVal(i) === val);
	if (index > -1) {
		selectedList.value.splice(index, 1);
	} else {
		selectedList.value.push({ ...item });
	}
};

const clearAll = () => {
	selectedList.value = [];
};

const confirm = () => {
	const ids = selectedList.value.map(item => getVal(item));
	const names = selectedList.value.map(item => getLabel(item)).join('、');
	displayText.value = names;
	
	emit('update:modelValue', ids);
	emit('update:namesValue', names);
	emit('change', { ids, names });
	
	closePopup();
};

// 过滤左侧：剔除已选的
const filteredList = computed(() => {
	return list.value.filter(item => 
		!selectedList.value.some(sel => getVal(sel) === getVal(item))
	);
});

// 过滤右侧：支持搜索
const filteredSelectedList = computed(() => {
	if (!keyword.value) return selectedList.value;
	return selectedList.value.filter(item => 
		String(getLabel(item)).includes(keyword.value) || String(getVal(item)).includes(keyword.value)
	);
});
</script>

<style scoped lang="scss">
.select-multiple-wrapper {
	.input-box {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 20rpx 24rpx;
		background-color: #f5f7fa;
		border-radius: 8rpx;
		min-height: 80rpx;
		box-sizing: border-box;

		.input-content {
			flex: 1;
			font-size: 28rpx;
			color: #333;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;

			&.is-empty {
				color: #c0c4cc;
			}
		}
	}

	.native-mask {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.5);
		z-index: 9999;
		display: flex;
		flex-direction: column;
		justify-content: flex-end; 
	}

	.native-popup {
		width: 100%;
		background: #fff;
		border-radius: 24rpx 24rpx 0 0;
		overflow: hidden;
		animation: slideUp 0.3s ease-out forwards;
	}

	@keyframes slideUp {
		from { transform: translateY(100%); }
		to { transform: translateY(0); }
	}

	.popup-content {
		display: flex;
		flex-direction: column;
		height: 80vh;
		background: #fff;

		.popup-header {
			display: flex;
			align-items: center;
			justify-content: space-between;
			padding: 30rpx;
			border-bottom: 1rpx solid #f0f2f5;

			.header-title {
				font-size: 32rpx;
				font-weight: 600;
				color: #333;
			}
		}

		.search-box {
			padding: 20rpx 30rpx;
			background: #fff;
			border-bottom: 1rpx solid #f0f2f5;
		}

		.split-layout {
			display: flex;
			flex: 1;
			height: 0;
			background: #fff;

			.left-col,
			.right-col {
				flex: 1;
				display: flex;
				flex-direction: column;
				overflow: hidden;
			}

			.left-col {
				border-right: 1rpx solid #f0f2f5;
				background-color: #f8f9fc;
			}

			.right-col {
				background-color: #fff;
			}

			.col-header {
				display: flex;
				justify-content: space-between;
				align-items: center;
				padding: 16rpx 20rpx;
				background: #f0f2f5;

				.col-title {
					font-size: 26rpx;
					color: #666;
					font-weight: 500;
				}

				.clear-btn {
					font-size: 24rpx;
					color: #fa3534;
				}
			}

			.list-scroll {
				flex: 1;
				height: 0;

				.loading-box {
					display: flex;
					justify-content: center;
					padding-top: 50rpx;
				}

				.list-item {
					display: flex;
					align-items: center;
					justify-content: space-between;
					padding: 20rpx;
					border-bottom: 1rpx solid #f5f7fa;
					background: #fff;

					&.selected-item {
						background: #f0f7ff;
					}

					.item-info {
						display: flex;
						flex-direction: column;
						overflow: hidden;
						flex: 1;

						.item-name {
							font-size: 28rpx;
							color: #333;
							font-weight: 500;
							white-space: nowrap;
							overflow: hidden;
							text-overflow: ellipsis;
						}

						.item-id {
							font-size: 22rpx;
							color: #909399;
							margin-top: 4rpx;
						}
					}
				}
			}
		}

		.popup-footer {
			padding: 20rpx 30rpx;
			background: #fff;
			border-top: 1rpx solid #f0f2f5;
			padding-bottom: calc(20rpx + constant(safe-area-inset-bottom));
			padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
		}
	}
}
</style>