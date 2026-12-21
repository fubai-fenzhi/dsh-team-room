window.__ModuleLoader__.load({
  id: 'dsh-team-room',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const ROOM = '/team-room/';
    const buttonStyle = {
      padding: '4px 8px',
      fontSize: '12px',
      borderRadius: '6px',
      border: '1px solid rgba(127,127,127,.4)',
      background: 'transparent',
      color: 'inherit',
      cursor: 'pointer',
    };

    const store = { open: false, subs: new Set() };
    function notify() {
      for (const listener of store.subs) listener();
    }
    function setOpen(value) {
      store.open = value;
      notify();
    }
    function useOpen() {
      const [open, setState] = React.useState(store.open);
      React.useEffect(() => {
        const listener = () => setState(store.open);
        store.subs.add(listener);
        return () => store.subs.delete(listener);
      }, []);
      return open;
    }

    function RoomFrame({ height }) {
      return h('div', { style: { display: 'flex', flexDirection: 'column', width: '100%', height: height } },
        h('iframe', {
          src: ROOM,
          title: '协作室',
          style: { flex: '1', width: '100%', border: 0, background: '#fff', borderRadius: '8px' },
        }),
        h('div', { style: { fontSize: '11px', opacity: 0.6, padding: '4px 2px' } },
          '面板空白？点这里', h('a', { href: ROOM, target: '_blank', rel: 'noreferrer', style: { color: 'inherit' } }, '在新窗口打开协作室')),
      );
    }

    function SettingsTab() {
      return h(RoomFrame, { height: 'calc(100vh - 180px)' });
    }

    // 主面板：从左侧栏「协作室」进来后占满主区域
    function RoomPage() {
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, padding: '8px', boxSizing: 'border-box' },
      },
      h('iframe', {
        src: ROOM,
        title: '协作室',
        style: { flex: '1', width: '100%', border: 0, borderRadius: '8px', background: '#fff' },
      }));
    }

    function RoomIcon() {
      return h('span', { style: { fontSize: '15px', lineHeight: 1 }, 'aria-hidden': 'true' }, '👥');
    }

    return {
      inject: ['slots', 'layout'],
      apply(ctx) {
        // 左侧主菜单项（插件 / 自动化任务 同一排）
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'team-room',
          children: {},
        }, RoomPage));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'team-room',
          order: 1,
          label: '协作室',
        }, RoomIcon));

        // 主入口只有一个：左侧栏「协作室」；底栏按钮已按老板要求去掉
        ctx.slots.inject('settings.plugins.tab', () => ctx.slots.register({
          name: 'settings.plugins.tab',
          id: 'team-room',
          order: 53,
          label: '协作室',
        }, SettingsTab));

        // 0.10.0：协作室「定时任务」页签里的「打开 DSH 自动化任务页」按钮 —
        // 页面在 iframe 内，向宿主发消息，由这里切到 DSH 的 schedules 主面板。
        const onMessage = (event) => {
          if (event.origin !== window.location.origin) return;
          if (!event.data || event.data.type !== 'dsh-team-room:open-schedules') return;
          try { ctx.layout.selectPanel('schedules'); } catch (error) { console.warn('[team-room] open schedules failed:', error); }
        };
        window.addEventListener('message', onMessage);
        ctx.effect(() => () => window.removeEventListener('message', onMessage));
      },
    };
  },
});
