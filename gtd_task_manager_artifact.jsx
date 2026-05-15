import React, { useMemo, useReducer } from 'react';

const initialState = {
  items: [
    { id: 'task-root-1', type: 'task', title: 'Review JWT audience handling', done: false, parentId: null },
    { id: 'task-root-2', type: 'task', title: 'Write DeleteUser expiry test case', done: true, parentId: null },
    { id: 'task-root-3', type: 'task', title: 'Document productId lookup path', done: false, parentId: null },
    { id: 'project-1', type: 'project', title: 'RenewOrder Hardening', open: false, parentId: null },
    { id: 'task-p1-1', type: 'task', title: 'Add audience validation to RenewOrder', done: false, parentId: 'project-1' },
    { id: 'task-p1-2', type: 'task', title: 'Verify invalid token returns 401', done: false, parentId: 'project-1' },
    { id: 'project-2', type: 'project', title: 'DeleteUser Flow', open: true, parentId: null },
    { id: 'task-p2-1', type: 'task', title: 'Trace role scope enforcement', done: false, parentId: 'project-2' },
    { id: 'task-p2-2', type: 'task', title: 'Test cross-order removal path', done: false, parentId: 'project-2' }
  ],
  order: [
    'task-root-1',
    'project-1',
    'task-root-2',
    'project-2',
    'task-root-3',
    'task-p1-1',
    'task-p1-2',
    'task-p2-1',
    'task-p2-2'
  ],
  dragId: null,
  dropTarget: null
};

function byId(items) {
  return items.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {});
}

function rootIds(state) {
  const itemsMap = byId(state.items);
  return state.order.filter(id => itemsMap[id] && itemsMap[id].parentId === null);
}

function childIds(state, projectId) {
  const itemsMap = byId(state.items);
  return state.order.filter(id => itemsMap[id] && itemsMap[id].parentId === projectId);
}

function nextProjectTitle(items) {
  const count = items.filter(item => item.type === 'project').length + 1;
  return `New Project ${count}`;
}

function reorderArray(ids, movingId, targetId, placeAfter) {
  const next = ids.filter(id => id !== movingId);
  const targetIndex = next.indexOf(targetId);
  if (targetIndex < 0) {
    next.push(movingId);
    return next;
  }
  const insertAt = placeAfter ? targetIndex + 1 : targetIndex;
  next.splice(insertAt, 0, movingId);
  return next;
}

function reducer(state, action) {
  switch (action.type) {
    case 'toggle-task':
      return {
        ...state,
        items: state.items.map(item =>
          item.id === action.id ? { ...item, done: !item.done } : item
        )
      };
    case 'rename-item':
      return {
        ...state,
        items: state.items.map(item =>
          item.id === action.id ? { ...item, title: action.title } : item
        )
      };
    case 'toggle-project':
      return {
        ...state,
        items: state.items.map(item =>
          item.id === action.id ? { ...item, open: !item.open } : item
        )
      };
    case 'drag-start':
      return { ...state, dragId: action.id, dropTarget: null };
    case 'drag-over':
      return { ...state, dropTarget: action.target };
    case 'drag-end':
      return { ...state, dragId: null, dropTarget: null };
    case 'drop-on-project': {
      const dragged = state.items.find(item => item.id === action.dragId);
      if (!dragged || dragged.id === action.projectId) return state;
      return {
        ...state,
        dragId: null,
        dropTarget: null,
        items: state.items.map(item =>
          item.id === dragged.id ? { ...item, parentId: action.projectId } : item
        ),
        order: reorderArray(state.order, dragged.id, action.projectId, true)
      };
    }
    case 'drop-to-root': {
      const dragged = state.items.find(item => item.id === action.dragId);
      if (!dragged) return state;
      return {
        ...state,
        dragId: null,
        dropTarget: null,
        items: state.items.map(item =>
          item.id === dragged.id ? { ...item, parentId: null } : item
        ),
        order: reorderArray(state.order, dragged.id, action.targetId, action.placeAfter)
      };
    }
    case 'drop-on-task': {
      const dragItem = state.items.find(item => item.id === action.dragId);
      const targetItem = state.items.find(item => item.id === action.targetId);
      if (!dragItem || !targetItem || dragItem.id === targetItem.id) return state;

      if (targetItem.parentId === null && dragItem.parentId === null) {
        const projectId = `project-${crypto.randomUUID()}`;
        const project = {
          id: projectId,
          type: 'project',
          title: nextProjectTitle(state.items),
          open: true,
          parentId: null
        };

        return {
          ...state,
          dragId: null,
          dropTarget: null,
          items: state.items
            .map(item => {
              if (item.id === dragItem.id || item.id === targetItem.id) {
                return { ...item, parentId: projectId };
              }
              return item;
            })
            .concat(project),
          order: (() => {
            const stripped = state.order.filter(id => id !== dragItem.id && id !== targetItem.id);
            const targetIndex = stripped.indexOf(targetItem.id);
            const insertAt = targetIndex < 0 ? stripped.length : targetIndex;
            stripped.splice(insertAt, 0, projectId, targetItem.id, dragItem.id);
            return stripped;
          })()
        };
      }

      if (targetItem.parentId === null) {
        return {
          ...state,
          dragId: null,
          dropTarget: null,
          items: state.items.map(item =>
            item.id === dragItem.id ? { ...item, parentId: null } : item
          ),
          order: reorderArray(state.order, dragItem.id, targetItem.id, false)
        };
      }

      return {
        ...state,
        dragId: null,
        dropTarget: null,
        items: state.items.map(item =>
          item.id === dragItem.id ? { ...item, parentId: targetItem.parentId } : item
        ),
        order: reorderArray(state.order, dragItem.id, targetItem.id, true)
      };
    }
    default:
      return state;
  }
}

function dropMeta(state, id, mode) {
  if (!state.dropTarget || state.dropTarget.id !== id || state.dropTarget.mode !== mode) return '';
  return state.dropTarget.position ? ` is-${state.dropTarget.position}` : ' is-active';
}

function TaskRow({ item, depth = 0, state, dispatch, childrenCount = 0 }) {
  const isProject = item.type === 'project';

  function onDragOver(event, target) {
    if (!state.dragId || state.dragId === item.id) return;
    event.preventDefault();
    dispatch({ type: 'drag-over', target });
  }

  function onDropRoot(event) {
    if (!state.dragId || state.dragId === item.id) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const placeAfter = event.clientY > rect.top + rect.height / 2;
    dispatch({
      type: 'drop-to-root',
      dragId: state.dragId,
      targetId: item.id,
      placeAfter
    });
  }

  function onDropTask(event) {
    if (!state.dragId || state.dragId === item.id) return;
    event.preventDefault();
    dispatch({ type: 'drop-on-task', dragId: state.dragId, targetId: item.id });
  }

  function onDropProject(event) {
    if (!state.dragId || state.dragId === item.id) return;
    event.preventDefault();
    dispatch({ type: 'drop-on-project', dragId: state.dragId, projectId: item.id });
  }

  return (
    <div
      className={`gtd-row${state.dragId === item.id ? ' is-dragging' : ''}${dropMeta(
        state,
        item.id,
        isProject ? 'project' : 'task'
      )}`}
      style={{ '--depth': depth }}
      draggable
      onDragStart={() => dispatch({ type: 'drag-start', id: item.id })}
      onDragEnd={() => dispatch({ type: 'drag-end' })}
      onDragOver={event => {
        if (isProject) {
          onDragOver(event, { id: item.id, mode: 'project' });
          return;
        }
        const rect = event.currentTarget.getBoundingClientRect();
        const position = event.clientY > rect.top + rect.height / 2 ? 'after' : 'before';
        onDragOver(event, { id: item.id, mode: 'task', position });
      }}
      onDrop={isProject ? onDropProject : onDropTask}
    >
      <div className="gtd-rowSurface" onDrop={!isProject ? onDropRoot : undefined}>
        <button
          className={`gtd-toggle${isProject ? ' is-folder' : ''}${item.done ? ' is-done' : ''}`}
          type="button"
          onClick={() => {
            if (isProject) {
              dispatch({ type: 'toggle-project', id: item.id });
              return;
            }
            dispatch({ type: 'toggle-task', id: item.id });
          }}
        >
          {isProject ? (item.open ? '▾' : '▸') : item.done ? '●' : '○'}
        </button>
        <input
          className={`gtd-title${item.done ? ' is-done' : ''}${isProject ? ' is-project' : ''}`}
          value={item.title}
          onChange={event => dispatch({ type: 'rename-item', id: item.id, title: event.target.value })}
        />
        {isProject ? <span className="gtd-badge">{childrenCount}</span> : null}
      </div>
    </div>
  );
}

export default function GtdTaskManagerArtifact() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const itemsMap = useMemo(() => byId(state.items), [state.items]);
  const roots = useMemo(() => rootIds(state), [state]);

  return (
    <div className="gtd-shell">
      <style>{`
        :root {
          --gtd-indent: calc(var(--radius) * 8);
          --gtd-gap: calc(var(--radius) * 4);
          --gtd-stroke: var(--ink-faint);
          --gtd-highlight: color-mix(in srgb, var(--accent) 18%, var(--surface));
          --gtd-highlight-strong: color-mix(in srgb, var(--accent) 34%, var(--surface));
          --gtd-shadow: 0 12px 32px color-mix(in srgb, var(--ink) 8%, transparent);
        }

        .gtd-shell {
          display: grid;
          gap: var(--gtd-gap);
          padding: calc(var(--radius) * 10);
          background: linear-gradient(180deg, color-mix(in srgb, var(--bg) 92%, white), var(--bg));
          color: var(--ink);
          font-family: 'DM Mono', monospace;
        }

        .gtd-header {
          display: grid;
          gap: calc(var(--radius) * 2);
        }

        .gtd-label {
          font-size: .65rem;
          letter-spacing: .18em;
          text-transform: uppercase;
          color: var(--ink-muted);
        }

        .gtd-heading {
          font-family: 'Fraunces', serif;
          font-size: 2.2rem;
          font-weight: 200;
          line-height: 1;
        }

        .gtd-subtitle {
          color: var(--ink-muted);
          font-size: .75rem;
          max-width: 68ch;
        }

        .gtd-board {
          display: grid;
          gap: calc(var(--radius) * 3);
          background: color-mix(in srgb, var(--surface) 92%, white);
          border: 1px solid var(--gtd-stroke);
          border-radius: calc(var(--radius) * 4);
          padding: calc(var(--radius) * 4);
          box-shadow: var(--gtd-shadow);
        }

        .gtd-list {
          display: grid;
          gap: 1px;
        }

        .gtd-row {
          position: relative;
          padding-left: calc(var(--depth, 0) * var(--gtd-indent));
        }

        .gtd-row::before,
        .gtd-row::after {
          content: '';
          position: absolute;
          left: calc(var(--depth, 0) * var(--gtd-indent));
          right: 0;
          height: 2px;
          opacity: 0;
          background: var(--gtd-highlight-strong);
          transition: opacity .16s ease;
        }

        .gtd-row::before { top: -1px; }
        .gtd-row::after { bottom: -1px; }
        .gtd-row.is-before::before { opacity: 1; }
        .gtd-row.is-after::after { opacity: 1; }
        .gtd-row.is-active .gtd-rowSurface { background: var(--gtd-highlight); }
        .gtd-row.is-dragging { opacity: .45; }

        .gtd-rowSurface {
          display: flex;
          align-items: center;
          gap: calc(var(--radius) * 3);
          min-height: calc(var(--radius) * 14);
          padding: calc(var(--radius) * 3) calc(var(--radius) * 3.5);
          border: 1px solid transparent;
          border-radius: calc(var(--radius) * 3);
          background: var(--surface);
          transition: background .16s ease, border-color .16s ease, transform .16s ease;
        }

        .gtd-rowSurface:hover {
          background: color-mix(in srgb, var(--surface) 82%, white);
        }

        .gtd-toggle {
          border: none;
          background: none;
          color: var(--ink-muted);
          font: inherit;
          width: calc(var(--radius) * 5);
          cursor: pointer;
          padding: 0;
        }

        .gtd-toggle.is-folder {
          color: var(--accent);
        }

        .gtd-toggle.is-done {
          color: var(--done);
        }

        .gtd-title {
          flex: 1;
          min-width: 0;
          border: none;
          background: transparent;
          color: var(--ink);
          font: inherit;
          font-size: .82rem;
          line-height: 1.4;
          outline: none;
        }

        .gtd-title.is-project {
          font-weight: 500;
        }

        .gtd-title.is-done {
          color: var(--done);
          text-decoration: line-through;
        }

        .gtd-badge {
          min-width: calc(var(--radius) * 7);
          padding: calc(var(--radius) * 1.5) calc(var(--radius) * 2);
          border-radius: 999px;
          border: 1px solid var(--gtd-stroke);
          color: var(--ink-muted);
          text-align: center;
          font-size: .68rem;
        }

        .gtd-dropzone {
          border: 1px dashed var(--gtd-stroke);
          border-radius: calc(var(--radius) * 3);
          padding: calc(var(--radius) * 3.5);
          color: var(--ink-muted);
          text-align: center;
          font-size: .74rem;
          background: color-mix(in srgb, var(--surface) 85%, var(--bg));
        }

        .gtd-dropzone.is-active {
          border-color: var(--accent);
          background: var(--gtd-highlight);
          color: var(--ink);
        }

        @media (max-width: 720px) {
          .gtd-shell {
            padding: calc(var(--radius) * 6);
          }

          .gtd-heading {
            font-size: 1.8rem;
          }
        }
      `}</style>

      <div className="gtd-header">
        <div className="gtd-label">Task System</div>
        <div className="gtd-heading">Root Tasks + Projects</div>
        <div className="gtd-subtitle">
          Standalone tasks live at the root beside projects. Drag tasks onto projects to file them,
          drag a task onto another root task to create a new project, and drag children back out to
          the root to make them standalone again.
        </div>
      </div>

      <div className="gtd-board">
        <div
          className={`gtd-dropzone${
            state.dropTarget && state.dropTarget.id === '__root__' ? ' is-active' : ''
          }`}
          onDragOver={event => {
            if (!state.dragId) return;
            event.preventDefault();
            dispatch({ type: 'drag-over', target: { id: '__root__', mode: 'root' } });
          }}
          onDragLeave={() => dispatch({ type: 'drag-over', target: null })}
          onDrop={event => {
            if (!state.dragId) return;
            event.preventDefault();
            const lastRootId = roots[roots.length - 1];
            dispatch({
              type: 'drop-to-root',
              dragId: state.dragId,
              targetId: lastRootId || state.dragId,
              placeAfter: true
            });
          }}
        >
          Drop here to move a task back to the root level.
        </div>

        <div className="gtd-list">
          {roots.map(id => {
            const item = itemsMap[id];
            if (!item) return null;
            const children = item.type === 'project' ? childIds(state, item.id) : [];

            return (
              <React.Fragment key={item.id}>
                <TaskRow
                  item={item}
                  state={state}
                  dispatch={dispatch}
                  childrenCount={children.length}
                />
                {item.type === 'project' && item.open
                  ? children.map(childId => {
                      const child = itemsMap[childId];
                      return child ? (
                        <TaskRow key={child.id} item={child} depth={1} state={state} dispatch={dispatch} />
                      ) : null;
                    })
                  : null}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}
