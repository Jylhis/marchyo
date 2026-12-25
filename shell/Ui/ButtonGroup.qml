import QtQuick
import QtQuick.Layouts
import qs.Commons

// A row of mutually exclusive choices. `options` is a list of strings or of
// { value, label } objects; `value` is the chosen option's value. Left and
// Right move the choice while the group has focus.
FocusScope {
    id: root

    property var options: []
    // The value the parent supplies. A pick does not assign it, so a parent
    // binding stays alive; `chosen` is what the buttons show.
    property string value: ""
    property string picked: ""
    property bool hasPicked: false
    readonly property string chosen: root.hasPicked ? root.picked : root.value

    signal changed(string value)

    implicitWidth: row.implicitWidth
    implicitHeight: Style.panelRowHeight
    activeFocusOnTab: true

    function valueOf(opt): string {
        return typeof opt === "string" ? opt : String(opt.value);
    }

    function labelOf(opt): string {
        return typeof opt === "string" ? opt : String(opt.label !== undefined ? opt.label : opt.value);
    }

    function indexOfValue(): int {
        for (let i = 0; i < root.options.length; i++)
            if (root.valueOf(root.options[i]) === root.chosen)
                return i;
        return -1;
    }

    function step(delta: int): void {
        const n = root.options.length;
        if (n === 0)
            return;
        const cur = root.indexOfValue();
        const next = cur < 0 ? 0 : Math.max(0, Math.min(n - 1, cur + delta));
        root.choose(root.valueOf(root.options[next]));
    }

    function choose(v: string): void {
        if (v === root.chosen)
            return;
        root.picked = v;
        root.hasPicked = true;
        root.changed(v);
        Qt.callLater(root.settlePick);
    }

    // After the parent handled `changed`, its value either became the pick
    // (the local choice is redundant) or did not (the parent value shows).
    function settlePick(): void {
        if (root.hasPicked && root.value !== root.picked)
            root.hasPicked = false;
    }

    onValueChanged: root.hasPicked = false

    Keys.onLeftPressed: e => root.step(-1)
    Keys.onRightPressed: e => root.step(1)

    RowLayout {
        id: row
        anchors.fill: parent
        spacing: 0

        Repeater {
            model: root.options

            Button {
                required property var modelData
                required property int index

                Layout.fillWidth: true
                text: root.labelOf(modelData)
                selected: root.valueOf(modelData) === root.chosen
                focusable: false
                bordered: true
                onClicked: {
                    root.forceActiveFocus();
                    root.choose(root.valueOf(modelData));
                }
            }
        }
    }

    Rectangle {
        anchors.fill: parent
        visible: root.activeFocus
        color: "transparent"
        radius: Style.panelRadius
        border.color: Colors.focusRing
        border.width: Style.borderFocus
    }
}
