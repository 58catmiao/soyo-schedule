/** 无需挂载界面，在 Android 桌面刷新任务中直接渲染。 */
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { weekdayOf } from '../schedule';
import { AppData, WEEKDAY_LABELS } from '../types';
import { PreviewGroup, PreviewItem, widgetGroups } from './select';

const INK = '#10151C';
const SOFT = '#4F5B69';
const FAINT = '#5E6B7A';
const PRIMARY = '#B33A18';

function ItemRow({ item }: { item: PreviewItem }) {
  const time =
    item.startLabel && item.endLabel
      ? `${item.startLabel}-${item.endLabel}`
      : item.startLabel || '';
  const where = item.course.location || '';
  return (
    <FlexWidget style={{ flexDirection: 'row', marginTop: 8 }}>
      <FlexWidget
        style={{
          width: 3,
          backgroundColor: item.course.color as `#${string}`,
          borderRadius: 2,
          marginRight: 9,
        }}
      />
      <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
        <TextWidget
          text={item.course.name}
          style={{ fontSize: 13, color: INK, fontWeight: '600' }}
          maxLines={1}
          truncate="END"
        />
        <TextWidget
          text={time}
          style={{ fontSize: 10.5, color: SOFT, marginTop: 1 }}
          maxLines={1}
          truncate="END"
        />
        {where ? (
          <TextWidget
            text={where}
            style={{ fontSize: 10, color: FAINT, marginTop: 1 }}
            maxLines={1}
            truncate="END"
          />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}

function Group({ group }: { group: PreviewGroup }) {
  return (
    <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
      <TextWidget text={group.label} style={{ fontSize: 11, color: SOFT }} maxLines={1} />
      {group.items.map((item) => (
        <ItemRow key={item.course.id} item={item} />
      ))}
      {group.hiddenCount > 0 ? (
        <TextWidget
          text={`另有 ${group.hiddenCount} 节`}
          style={{ fontSize: 10, color: FAINT, marginTop: 6 }}
          maxLines={1}
        />
      ) : null}
    </FlexWidget>
  );
}

export function renderTodayWidget(data: AppData, now: Date, heightDp: number, widthDp = 280) {
  const groups = widgetGroups(data, now, widthDp, heightDp);
  const day = WEEKDAY_LABELS[weekdayOf(now)];
  return (
    <FlexWidget clickAction="OPEN_APP" accessibilityLabel="打开 soyo"
      style={{
        height: 'match_parent', width: 'match_parent', backgroundColor: '#F7F9FC',
        borderRadius: 22, padding: heightDp < 135 ? 10 : 14, flexDirection: 'column',
      }}>
      {heightDp >= 135 && (
        <TextWidget text={`soyo    ${now.getMonth() + 1} 月 ${now.getDate()} 日  周${day}`}
          style={{ color: PRIMARY, fontWeight: '700', fontSize: 12, marginBottom: 6 }} maxLines={1} />
      )}
      {groups.length ? (
        <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>
          {groups.map((group) => <Group key={group.label} group={group} />)}
        </FlexWidget>
      ) : (
        <TextWidget text={data.courses.length ? '未来两周没有课' : '打开 soyo 导入课表'}
          style={{ fontSize: 13, color: SOFT }} maxLines={2} />
      )}
    </FlexWidget>
  );
}
