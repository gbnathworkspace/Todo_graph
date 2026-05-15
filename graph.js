class GraphManager {
  constructor(api) {
    this.api = api;
    this.container = api.container;
    this.playground = api.playground;
    this.svg = api.svg;
    this.nodes = api.nodes;
    this.vectorsGroup = api.vectorsGroup;

    this.activeLinkingSource = null;
    this.tempLinkLine = null;
    this.isPanning = false;
    this.draggedBall = null;
    this.draggedMoved = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragThreshold = 5;
    this.dragOffset = { x: 0, y: 0 };
    this.panStartX = 0;
    this.panStartY = 0;
    this.scrollLeft = 0;
    this.scrollTop = 0;

    // Bug 4: defer pan restore until the container actually has layout
    // (it's display:none at construction time, so scrollLeft assignments are no-ops).
    this._panRestored = false;

    this.init();
  }

  // ---------- helpers ----------

  // Convert viewport coords -> playground-internal coords.
  // getBoundingClientRect() already accounts for container scroll,
  // so do NOT add scrollLeft/scrollTop on top.
  _toPlayground(clientX, clientY) {
    const rect = this.playground.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  // Safely parse a boundary's pixel rect from its inline styles.
  _boundaryRect(boundary) {
    const left = parseFloat(boundary.style.left);
    const top = parseFloat(boundary.style.top);
    const width = parseFloat(boundary.style.width);
    const height = parseFloat(boundary.style.height);
    if (!Number.isFinite(left) || !Number.isFinite(top) ||
        !Number.isFinite(width) || !Number.isFinite(height)) return null;
    return { left, top, width, height };
  }

  // Bug 4: only restore once, and only when the container is actually laid out.
  _restorePanIfNeeded() {
    if (this._panRestored) return;
    if (this.container.clientWidth === 0) return; // still display:none or detached
    const savedPan = localStorage.getItem('graph-pan-v1');
    if (savedPan) {
      try {
        const { left, top } = JSON.parse(savedPan);
        this.container.scrollLeft = left;
        this.container.scrollTop = top;
      } catch (e) {}
    }
    this._panRestored = true;
  }

  // ---------- init ----------

  init() {
    // Fullscreen Toggle
    if (this.api.buttons.fullscreen) {
      this.api.buttons.fullscreen.onclick = () => {
        const isFS = this.container.classList.toggle('is-fullscreen');
        this.api.buttons.fullscreen.textContent = isFS ? '✖ Exit Fullscreen' : '⛶ Fullscreen';
        this.api.buttons.fullscreen.classList.toggle('active', isFS);
        document.body.style.overflow = isFS ? 'hidden' : '';
        if (isFS) this.render();
      };
    }

    // Add Ball
    if (this.api.buttons.addBall) {
      this.api.buttons.addBall.onclick = () => {
        if (this.api.openAddTaskModal) {
          this.api.openAddTaskModal((data) => {
            const tasks = this.api.getTasks();
            tasks.push({
              id: Date.now(),
              text: data.text,
              done: false,
              hardness: data.hardness || 50,
              parentId: null,
              deps: [],
              x: 100 + Math.random() * 400,
              y: 100 + Math.random() * 400
            });
            this.api.save();
            this.render();
          });
          return;
        }
        const text = prompt('Task text:');
        if (!text) return;
        const tasks = this.api.getTasks();
        tasks.push({
          id: Date.now(),
          text,
          done: false,
          hardness: 50,
          parentId: null,
          deps: [],
          x: 100 + Math.random() * 400,
          y: 100 + Math.random() * 400
        });
        this.api.save();
        this.render();
      };
    }

    // Add Boundary
    // Bug 3: give new boundaries a default rect (w/h) so they are visible and droppable
    //        before any child has been placed inside.
    if (this.api.buttons.addBoundary) {
      this.api.buttons.addBoundary.onclick = () => {
        if (this.api.openAddTaskModal) {
          this.api.openAddTaskModal((data) => {
            this.api.getTasks().push({
              id: Date.now(),
              text: data.text,
              done: false,
              type: 'project',
              open: true,
              parentId: null,
              x: 100,
              y: 100,
              w: 280,
              h: 220
            });
            this.api.save();
            this.render();
          }, true);
          return;
        }
        const text = prompt('Project name:');
        if (!text) return;
        this.api.getTasks().push({
          id: Date.now(),
          text,
          done: false,
          type: 'project',
          open: true,
          parentId: null,
          x: 100,
          y: 100,
          w: 280,
          h: 220
        });
        this.api.save();
        this.render();
      };
    }

    // Reset Layout
    if (this.api.buttons.reset) {
      this.api.buttons.reset.onclick = () => {
        // Reset scroll position
        this.container.scrollLeft = 0;
        this.container.scrollTop = 0;
        localStorage.removeItem('graph-pan-v1');

        const tasks = this.api.getTasks();
        const balls = tasks.filter(t => !this.api.isProject(t));
        
        balls.forEach((t, i) => {
          t.x = 150 + (i % 5) * 200;
          t.y = 150 + Math.floor(i / 5) * 200;
        });

        // Projects will automatically re-position around their children in render()
        this.api.save();
        this.render();
      };
    }

    // Panning
    // Bug 8: dropped the dead `.project-boundary` branch — those have pointer-events:none
    //        in CSS, so they can never be e.target.
    this.playground.addEventListener('mousedown', e => {
      if (e.target !== this.playground && e.target !== this.svg) return;
      this.isPanning = true;
      const cRect = this.container.getBoundingClientRect();
      this.panStartX = e.clientX - cRect.left;
      this.panStartY = e.clientY - cRect.top;
      this.scrollLeft = this.container.scrollLeft;
      this.scrollTop = this.container.scrollTop;
    });

    window.addEventListener('mousemove', e => {
      if (this.isPanning) {
        e.preventDefault();
        const cRect = this.container.getBoundingClientRect();
        const x = e.clientX - cRect.left;
        const y = e.clientY - cRect.top;
        this.container.scrollLeft = this.scrollLeft - (x - this.panStartX);
        this.container.scrollTop = this.scrollTop - (y - this.panStartY);
      }

      if (this.draggedBall) {
        const p = this._toPlayground(e.clientX, e.clientY);
        const dx = p.x - this.dragStartX;
        const dy = p.y - this.dragStartY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (!this.draggedMoved && dist > this.dragThreshold) {
          this.draggedMoved = true;
        }

        if (this.draggedMoved) {
          // Bug 5: compute the ball position in playground coords, not by mixing
          //        viewport coords (clientX) with playground coords (t.x).
          this.draggedBall.x = p.x - this.dragOffset.x;
          this.draggedBall.y = p.y - this.dragOffset.y;

          const ballEl = document.getElementById(`ball-${this.draggedBall.id}`);
          if (ballEl) {
            ballEl.style.left = `${this.draggedBall.x}px`;
            ballEl.style.top = `${this.draggedBall.y}px`;
          }

          // Visual feedback for boundary grouping
          const midX = this.draggedBall.x + 50;
          const midY = this.draggedBall.y + 50;
          let targetProject = null;

          this.api.getTasks().filter(this.api.isProject).forEach(proj => {
            const boundary = document.getElementById(`boundary-${proj.id}`);
            if (!boundary) return;
            boundary.style.borderColor = '';
            const rect = this._boundaryRect(boundary);
            if (!rect) return;
            if (midX > rect.left && midX < rect.left + rect.width &&
                midY > rect.top && midY < rect.top + rect.height) {
              targetProject = boundary;
            }
          });
          if (targetProject) targetProject.style.borderColor = 'var(--accent)';

          this.updateVectors();
          this.updateBoundaries();
        }
      }
    });

    // Cleanup that runs on every "drag ended" path, regardless of cause.
    const finishDrag = (e) => {
      const wasPanning = this.isPanning;
      const ball = this.draggedBall;
      const moved = this.draggedMoved;

      // Clear state IMMEDIATELY to prevent stickiness
      this.isPanning = false;
      this.draggedBall = null;
      this.draggedMoved = false;

      if (wasPanning) {
        localStorage.setItem('graph-pan-v1', JSON.stringify({
          left: this.container.scrollLeft,
          top: this.container.scrollTop
        }));
      }

      if (ball) {
        const ballEl = document.getElementById(`ball-${ball.id}`);
        if (ballEl) ballEl.classList.remove('is-dragging');

        if (!moved && !this.api.isProject(ball)) {
          ball.done = !ball.done; // Toggle status on click
          this.api.save();
          this.render();
          return; // render() will handle the rest
        }

        // Spatial project assignment
        const midX = ball.x + 50;
        const midY = ball.y + 50;
        let newParentId = null;

        this.api.getTasks().filter(this.api.isProject).forEach(proj => {
          const boundary = document.getElementById(`boundary-${proj.id}`);
          if (!boundary) return;
          boundary.style.borderColor = '';
          const rect = this._boundaryRect(boundary);
          if (!rect) return;
          if (midX > rect.left && midX < rect.left + rect.width &&
              midY > rect.top && midY < rect.top + rect.height) {
            newParentId = proj.id;
          }
        });

        if (ball.parentId !== newParentId) {
          ball.parentId = newParentId;
          this.render();
        }
        this.api.save();
      }
    };

    // Use capture phase (true) to ensure cleanup runs even if other listeners stop propagation
    window.addEventListener('mouseup', finishDrag, true);
    document.addEventListener('mouseleave', finishDrag, true);
    window.addEventListener('blur', finishDrag, true);
  }

  // ---------- render ----------

  render() {
    // Re-bind live DOM refs (some callers re-create container during view switch).
    this.container = document.getElementById('graph-view-container');
    this.playground = document.getElementById('graph-playground');
    this.svg = document.getElementById('graph-svg');
    this.nodes = document.getElementById('graph-nodes');
    this.vectorsGroup = document.getElementById('graph-vectors-group');

    // Bug 4: try to restore pan now that the container may be visible.
    this._restorePanIfNeeded();

    const pg = this.playground;
    if (this.svg && pg) {
      this.svg.setAttribute('width', pg.scrollWidth);
      this.svg.setAttribute('height', pg.scrollHeight);
      this.svg.style.pointerEvents = 'none';
    }

    this.nodes.innerHTML = '';
    const tasks = this.api.getTasks();
    const projects = tasks.filter(this.api.isProject);
    const balls = tasks.filter(t => !this.api.isProject(t));

    // Default positions: only for balls. Projects are positioned by updateBoundaries().
    balls.forEach((t, i) => {
      if (t.x === undefined) t.x = 150 + (i % 5) * 200;
      if (t.y === undefined) t.y = 150 + Math.floor(i / 5) * 200;
    });

    projects.forEach(p => {
      const boundary = document.createElement('div');
      boundary.className = 'project-boundary';
      boundary.id = `boundary-${p.id}`;
      boundary.innerHTML = `<span class="project-boundary-label">${this.api.escHtml(p.text)}</span>`;
      this.nodes.appendChild(boundary);
    });

    balls.forEach(t => {
      const ball = document.createElement('div');
      const status = this.api.getTaskStatus(t);
      ball.className = `task-ball ${status}${t.done ? ' done' : ''}`;
      ball.id = `ball-${t.id}`;
      ball.style.left = `${t.x}px`;
      ball.style.top = `${t.y}px`;
      ball.innerHTML = `
        <span class="ball-text">${this.api.escHtml(t.text)}</span>
        <span class="ball-status">${status}</span>
        <div class="link-handle" title="Drag to create dependency"></div>
        <button class="delete" title="remove">✕</button>
      `;

      ball.onmousedown = (e) => {
        if (e.target.classList.contains('link-handle')) {
          this.startLinking(t, e);
          return;
        }
        if (e.target.classList.contains('delete')) {
          this.api.deleteTask(t.id);
          this.render();
          return;
        }
        e.preventDefault(); // Prevent native drag/selection
        this.draggedBall = t;
        this.draggedMoved = false;
        // Bug 5: store the click offset *within the ball* in playground coords.
        const p = this._toPlayground(e.clientX, e.clientY);
        this.dragStartX = p.x;
        this.dragStartY = p.y;
        this.dragOffset.x = p.x - t.x;
        this.dragOffset.y = p.y - t.y;
        ball.classList.add('is-dragging');
        e.stopPropagation();
      };

      ball.ondblclick = (e) => {
        t.done = true;
        this.api.save();
        this.render();
        e.stopPropagation();
      };

      this.nodes.appendChild(ball);
    });

    this.updateBoundaries();
    this.updateVectors();
  }

  // ---------- linking ----------

  startLinking(sourceTask, e) {
    e.preventDefault();
    e.stopPropagation();
    this.activeLinkingSource = sourceTask;

    this.svg = document.getElementById('graph-svg');
    const pg2 = document.getElementById('graph-playground');
    if (this.svg && pg2) {
      this.svg.setAttribute('width', pg2.scrollWidth);
      this.svg.setAttribute('height', pg2.scrollHeight);
    }
    this.tempLinkLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    this.tempLinkLine.setAttribute('class', 'vector-arrow');
    this.tempLinkLine.style.pointerEvents = 'none';
    this.svg.appendChild(this.tempLinkLine);

    let currentTargetBall = null;

    const onMouseMove = (me) => {
      // Bug 2: just convert viewport -> playground. Don't add scrollLeft on top
      //        of getBoundingClientRect — that double-counts the scroll.
      const p = this._toPlayground(me.clientX, me.clientY);
      const x1 = sourceTask.x + 50;
      const y1 = sourceTask.y + 50;
      const x2 = p.x;
      const y2 = p.y;

      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 10) {
        const angle = Math.atan2(dy, dx);
        this.tempLinkLine.setAttribute('x1', x1 + Math.cos(angle) * 50);
        this.tempLinkLine.setAttribute('y1', y1 + Math.sin(angle) * 50);
        this.tempLinkLine.setAttribute('x2', x2);
        this.tempLinkLine.setAttribute('y2', y2);
      } else {
        this.tempLinkLine.setAttribute('x1', x1);
        this.tempLinkLine.setAttribute('y1', y1);
        this.tempLinkLine.setAttribute('x2', x2);
        this.tempLinkLine.setAttribute('y2', y2);
      }

      const targetEl = document.elementFromPoint(me.clientX, me.clientY);
      const ballEl = targetEl ? targetEl.closest('.task-ball') : null;

      if (currentTargetBall) currentTargetBall.classList.remove('potential-target');
      if (ballEl && ballEl.id !== `ball-${sourceTask.id}`) {
        currentTargetBall = ballEl;
        currentTargetBall.classList.add('potential-target');

        const targetTask = this.api.getTasks().find(
          t => t.id === Number(currentTargetBall.id.replace('ball-', ''))
        );
        if (targetTask) {
          const tx = targetTask.x + 50;
          const ty = targetTask.y + 50;
          const dx2 = tx - x1;
          const dy2 = ty - y1;
          const angle2 = Math.atan2(dy2, dx2);
          this.tempLinkLine.setAttribute('x2', tx - Math.cos(angle2) * 55);
          this.tempLinkLine.setAttribute('y2', ty - Math.sin(angle2) * 55);
        }
      } else {
        currentTargetBall = null;
      }
    };

    const onMouseUp = (me) => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);

      if (this.tempLinkLine) {
        this.tempLinkLine.remove();
        this.tempLinkLine = null;
      }

      let finalTarget = currentTargetBall;
      if (!finalTarget) {
        const el = document.elementFromPoint(me.clientX, me.clientY);
        const fallback = el ? el.closest('.task-ball') : null;
        if (fallback && fallback.id !== `ball-${sourceTask.id}`) {
          finalTarget = fallback;
        }
      }

      if (finalTarget) {
        finalTarget.classList.remove('potential-target');
        const targetId = Number(finalTarget.id.replace('ball-', ''));
        if (targetId && targetId !== sourceTask.id) {
          this.addDependency(targetId, sourceTask.id);
        }
      }

      // Bug 1: ALWAYS redraw so a failed drop doesn't leave the canvas
      //        empty. render() rebuilds everything including statuses.
      this.render();
      this.activeLinkingSource = null;
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  addDependency(taskId, depId) {
    const tasks = this.api.getTasks();
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    if (!task.deps) task.deps = [];
    if (!task.deps.includes(depId)) {
      task.deps.push(depId);
      this.api.save();
    }
  }

  // ---------- drawing ----------

  updateVectors() {
    this.svg = document.getElementById('graph-svg');
    const pg = document.getElementById('graph-playground');
    if (this.svg && pg) {
      this.svg.setAttribute('width', pg.scrollWidth);
      this.svg.setAttribute('height', pg.scrollHeight);
    }

    this.vectorsGroup = document.getElementById('graph-vectors-group');
    if (!this.vectorsGroup) return;
    
    // Force a clean slate by clearing the container
    this.vectorsGroup.innerHTML = '';
    
    const tasks = this.api.getTasks();

    tasks.forEach(t => {
      if (!this.api.isProject(t) && t.deps) {
        t.deps.forEach(depId => {
          const dep = tasks.find(d => d.id === depId);
          if (dep && dep.x !== undefined && t.x !== undefined) {
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');

            const x1 = dep.x + 50;
            const y1 = dep.y + 50;
            const x2 = t.x + 50;
            const y2 = t.y + 50;

            const dx = x2 - x1;
            const dy = y2 - y1;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 10) return;

            const angle = Math.atan2(dy, dx);
            line.setAttribute('class', `vector-arrow${dep.done ? ' done' : ''}`);
            if (dep.done) {
              line.style.markerEnd = 'url(#arrowhead-done)';
            }
            line.setAttribute('x1', x1 + Math.cos(angle) * 50);
            line.setAttribute('y1', y1 + Math.sin(angle) * 50);
            line.setAttribute('x2', x2 - Math.cos(angle) * 55);
            line.setAttribute('y2', y2 - Math.sin(angle) * 55);

            // Midpoint for delete button
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;

            const deleteBtn = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            deleteBtn.setAttribute('class', 'link-delete-trigger');
            deleteBtn.setAttribute('transform', `translate(${midX}, ${midY})`);
            
            deleteBtn.innerHTML = `
              <circle class="link-delete-bg" r="8" />
              <text class="link-delete-text">✕</text>
            `;

            const doDelete = (e) => {
              e.stopPropagation();
              const liveTasks = this.api.getTasks();
              const liveTask = liveTasks.find(lt => lt.id === t.id);
              if (liveTask && liveTask.deps) {
                liveTask.deps = liveTask.deps.filter(id => id !== depId);
                this.api.save();
                this.render();
              }
            };

            deleteBtn.onclick = doDelete;
            line.onclick = doDelete;

            this.vectorsGroup.appendChild(line);
            this.vectorsGroup.appendChild(deleteBtn);
          }
        });
      }
    });
  }

  updateBoundaries() {
    this.api.getTasks().filter(this.api.isProject).forEach(p => {
      const boundary = document.getElementById(`boundary-${p.id}`);
      if (!boundary) return;
      const children = this.api.getChildTasks(p.id);

      let left, top, width, height;
      if (children.length > 0) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        children.forEach(c => {
          minX = Math.min(minX, c.x); minY = Math.min(minY, c.y);
          maxX = Math.max(maxX, c.x + 100); maxY = Math.max(maxY, c.y + 100);
        });
        left = minX - 40;
        top = minY - 40;
        width = maxX - minX + 80;
        height = maxY - minY + 80;
      } else {
        // Bug 3 + Bug 6: empty projects fall back to a stored default rect, so
        //                they're visible and droppable, and don't go ghost-mode
        //                when the last child leaves.
        left = (p.x !== undefined) ? p.x : 100;
        top = (p.y !== undefined) ? p.y : 100;
        width = p.w || 280;
        height = p.h || 220;
      }
      boundary.style.left = `${left}px`;
      boundary.style.top = `${top}px`;
      boundary.style.width = `${width}px`;
      boundary.style.height = `${height}px`;
    });
  }

  // Resolves overlaps between task balls using a simple repulsion logic.
  resolveOverlaps() {
    const balls = this.api.getTasks().filter(t => !this.api.isProject(t));
    const radius = 60; // Slightly more than the actual radius (50) for padding
    const iterations = 10;

    for (let i = 0; i < iterations; i++) {
      let moved = false;
      for (let j = 0; j < balls.length; j++) {
        for (let k = j + 1; k < balls.length; k++) {
          const b1 = balls[j];
          const b2 = balls[k];
          
          const dx = b2.x - b1.x;
          const dy = b2.y - b1.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const minDist = radius * 2;

          if (dist < minDist) {
            moved = true;
            const overlap = minDist - dist;
            const nx = dx / (dist || 1);
            const ny = dy / (dist || 1);
            
            const moveX = nx * overlap * 0.5;
            const moveY = ny * overlap * 0.5;

            b1.x -= moveX;
            b1.y -= moveY;
            b2.x += moveX;
            b2.y += moveY;
          }
        }
      }
      if (!moved) break;
    }
    this.api.save();
  }
}
