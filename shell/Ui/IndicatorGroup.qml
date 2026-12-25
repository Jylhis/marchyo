import QtQuick
import qs.Commons
import "../Commons/IndicatorLayout.js" as IndicatorLayout

Item {
    id: root

    property var entries: []
    property var resolve: null
    property var configure: null
    property bool indicatorsRevealed: false
    property bool fixedRight: false
    property var activeOrder: []
    readonly property bool shown: root.implicitWidth > 0

    // Reads `shown` only for a widget with no `indicatorActive`: the section's
    // reveal mask depends on this, and an indicator's `shown` on the mask.
    function widgetActive(widget): bool {
        if (!widget)
            return false;
        return widget.indicatorActive !== undefined ? widget.indicatorActive === true : widget.shown === true;
    }

    function cellWidth(cell): real {
        return cell ? cell.slotWidth : 0;
    }

    function desiredWidth(widget): real {
        return widget && widget.shown ? widget.implicitWidth : 0;
    }

    // The width a widget takes once revealed. A widget with no reveal state
    // (no `indicatorAvailable`) only ever takes its shown width.
    function naturalWidth(widget): real {
        if (!widget)
            return 0;
        const on = widget.indicatorAvailable !== undefined ? widget.indicatorAvailable : widget.shown;
        return on ? widget.implicitWidth : 0;
    }

    // Per-entry reveal permission from the section (Commons/IndicatorLayout
    // revealMask); null allows every entry.
    property var revealMask: null
    function mayReveal(i): bool {
        return !root.revealMask || root.revealMask[i] !== false;
    }

    // Inputs of the section's reveal mask. Neither depends on the reveal
    // state, so the mask cannot feed back into itself.
    readonly property var naturalWidths: {
        const widths = [];
        for (let i = 0; i < items.count; i++) {
            const cell = items.itemAt(i) as Loader;
            widths.push(root.naturalWidth(cell ? cell.item : null));
        }
        return widths;
    }

    readonly property var activeFlags: {
        const active = [];
        for (let i = 0; i < items.count; i++) {
            const cell = items.itemAt(i) as Loader;
            active.push(root.widgetActive(cell ? cell.item : null));
        }
        return active;
    }
    onActiveFlagsChanged: {
        root.activeOrder = IndicatorLayout.activeOrder(root.activeOrder, root.activeFlags);
    }

    readonly property var geometry: {
        const widths = [];
        for (let i = 0; i < items.count; i++) {
            const cell = items.itemAt(i) as Loader;
            widths.push(root.cellWidth(cell));
        }
        const flags = root.activeFlags;
        return IndicatorLayout.positions(widths, flags, root.fixedRight, root.activeOrder);
    }

    implicitWidth: root.geometry.total
    implicitHeight: Style.barHeight

    Repeater {
        id: items
        model: root.entries
        Loader {
            required property var modelData
            required property int index
            // Ui/BarIndicator reads the nearest ancestor's flag: this one.
            readonly property bool indicatorsRevealed: root.indicatorsRevealed && root.mayReveal(index)
            property real slotWidth: root.desiredWidth(item)
            Behavior on slotWidth {
                NumberAnimation {
                    duration: Style.duration(140)
                    easing.type: Easing.OutCubic
                }
            }
            x: root.geometry.offsets[index] || 0
            width: slotWidth
            height: root.height
            clip: true
            sourceComponent: root.resolve ? root.resolve(modelData.id) : null
            onLoaded: {
                if (root.configure)
                    root.configure(item, modelData);
            }
        }
    }
}
