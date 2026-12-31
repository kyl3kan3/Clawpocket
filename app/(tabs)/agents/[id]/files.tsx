import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  TextInput,
  Alert,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useAgentsStore } from "../../../../src/stores/agents";

export default function AgentFilesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <FileEditor key={id} id={id} />;
}

function FileEditor({ id }: { id: string }) {
  const { files, selectedAgentId, fetchFiles, readFile, writeFile } = useAgentsStore();
  const busy = useRef(false);
  const editVersion = useRef(0);
  const [pending, setPending] = useState(false);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (id) fetchFiles(id);
    return () => { editVersion.current++; };
  }, [id, fetchFiles]);

  // Lock synchronously (including double taps), and ignore late replies if
  // another input event arrived while a write or a file read was pending.
  const commit = async (save: boolean, version: number, nextFile?: string) => {
    if (!id || busy.current || version !== editVersion.current) return;
    busy.current = true;
    setPending(true);
    try {
      if (save) {
        if (!selectedFile) return;
        const confirmed = await writeFile(id, selectedFile, content);
        if (version !== editVersion.current) return;
        if (!confirmed) {
          Alert.alert("Save unconfirmed", "Your draft is still here. Check the file before retrying.");
          return;
        }
        setDirty(false);
        if (!nextFile) Alert.alert("Saved", `${selectedFile} updated`);
      }

      if (nextFile) {
        const result = await readFile(id, nextFile);
        if (version !== editVersion.current) return;
        if (result === null) {
          Alert.alert("Could not open file", "The editor still shows the previous file.");
          return;
        }
        editVersion.current++;
        setSelectedFile(nextFile);
        setContent(result);
        setDirty(false);
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  const handleSelectFile = (name: string) => {
    if (busy.current || name === selectedFile) return;
    const version = editVersion.current;
    if (dirty) {
      Alert.alert("Unsaved changes", "Save before switching?", [
        { text: "Discard", onPress: () => commit(false, version, name), style: "destructive" },
        { text: "Save", onPress: () => commit(true, version, name) },
        { text: "Cancel", style: "cancel" },
      ]);
    } else {
      void commit(false, version, name);
    }
  };

  return (
    <View className="flex-1 bg-slate-900">
      {/* File list */}
      <View className="border-b border-slate-700">
        <FlatList
          horizontal
          data={selectedAgentId === id ? files : []}
          keyExtractor={(item) => item.name}
          contentContainerStyle={{ padding: 12, gap: 8 }}
          renderItem={({ item }) => (
            <Pressable disabled={pending} onPress={() => handleSelectFile(item.name)}>
              <View
                className={`px-3 py-2 rounded-lg ${
                  selectedFile === item.name ? "bg-indigo-600" : "bg-slate-800"
                }`}
              >
                <Text
                  className={`text-xs font-mono ${
                    selectedFile === item.name
                      ? "text-white"
                      : "text-slate-300"
                  }`}
                >
                  {item.name}
                </Text>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <Text className="text-xs text-slate-500">No files</Text>
          }
        />
      </View>

      {/* Editor */}
      {selectedFile ? (
        <View className="flex-1">
          <View className="flex-row items-center justify-between px-4 py-2 bg-slate-800">
            <Text className="text-xs text-slate-400 font-mono">
              {selectedFile}
              {dirty && " *"}
            </Text>
            <Pressable
              onPress={() => commit(true, editVersion.current)}
              disabled={!dirty || pending}
            >
              <Text
                className={`text-xs font-medium ${
                  dirty && !pending ? "text-indigo-400" : "text-slate-600"
                }`}
              >
                Save
              </Text>
            </Pressable>
          </View>
          <TextInput
            className="flex-1 bg-slate-900 px-4 py-3 text-sm text-slate-200 font-mono"
            key={selectedFile}
            editable={!pending}
            value={content}
            onChangeText={(v) => {
              editVersion.current++;
              setContent(v);
              setDirty(true);
            }}
            multiline
            textAlignVertical="top"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm text-slate-500">
            Select a file to edit
          </Text>
        </View>
      )}
    </View>
  );
}
